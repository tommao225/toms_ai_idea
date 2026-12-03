using System.Text.Encodings.Web;
using System.Text.Json;
using BCnEncoder.Decoder;
using BCnEncoder.Shared;
using CUE4Parse.Encryption.Aes;
using CUE4Parse.FileProvider;
using CUE4Parse.MappingsProvider.Usmap;
using CUE4Parse.UE4.Assets.Exports.Engine;
using CUE4Parse.UE4.Assets.Exports.Texture;
using CUE4Parse.UE4.Assets.Objects;
using CUE4Parse.UE4.Objects.Core.Misc;
using CUE4Parse.UE4.Versions;

var parsed = ParseArgs(args);
if (parsed is null)
{
    Console.Error.WriteLine("""
        usage:
          PbzExtract loc      --paks <dir> --mapping <usmap> --key <hex> --out <json>
          PbzExtract textures --paks <dir> --mapping <usmap> --key <hex> --filter <text> --out <dir>
        """);
    return 1;
}

var (command, values) = parsed.Value;
if (!values.TryGetValue("paks", out var paks) ||
    !values.TryGetValue("mapping", out var mapping) ||
    !values.TryGetValue("key", out var aesKey))
{
    Console.Error.WriteLine("缺少 --paks、--mapping 或 --key");
    return 1;
}

if (!Directory.Exists(paks) || !File.Exists(mapping))
{
    Console.Error.WriteLine("找不到游戏目录或映射文件");
    return 1;
}

var provider = new DefaultFileProvider(
    paks,
    SearchOption.TopDirectoryOnly,
    true,
    new VersionContainer(EGame.GAME_UE5_7));
provider.MappingsContainer = new FileUsmapTypeMappingsProvider(mapping);
provider.Initialize();
provider.SubmitKey(new FGuid(), new FAesKey(aesKey));
provider.Mount();
Console.WriteLine($"已挂载 {provider.Files.Count} 个文件");

if (command == "loc")
{
    var output = values.GetValueOrDefault("out") ?? "loc-table.json";
    DumpLoc(provider, output);
    return 0;
}

if (command == "textures")
{
    var filter = values.GetValueOrDefault("filter") ?? "/ui/";
    var output = values.GetValueOrDefault("out") ?? "textures";
    DumpTextures(provider, filter, output);
    return 0;
}

Console.Error.WriteLine($"未知命令：{command}");
return 1;

static void DumpLoc(DefaultFileProvider provider, string output)
{
    var package = provider.LoadPackage(
        "ProjectPBZ/Content/PBZContent/DataTable/Localizaion/DT_LocTable.uasset");
    var table = package.GetExports().OfType<UDataTable>().First();
    Console.WriteLine($"本地化行数：{table.RowMap.Count}");

    var rows = new List<Dictionary<string, string>>(table.RowMap.Count);
    foreach (var (name, value) in table.RowMap)
    {
        rows.Add(new Dictionary<string, string>
        {
            ["key"] = name.ToString(),
            ["zh"] = Read(value, "lang_zh_Hans"),
            ["en"] = Read(value, "lang_en"),
            ["speaker"] = Read(value, "Speaker"),
            ["comments"] = Read(value, "Comments"),
        });
    }

    var directory = Path.GetDirectoryName(Path.GetFullPath(output));
    if (!string.IsNullOrEmpty(directory))
    {
        Directory.CreateDirectory(directory);
    }

    var json = JsonSerializer.Serialize(
        rows,
        new JsonSerializerOptions
        {
            WriteIndented = true,
            Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping,
        });
    File.WriteAllText(output, json + "\n");
    Console.WriteLine($"写出 {rows.Count} 行到 {output}");
}

static void DumpTextures(DefaultFileProvider provider, string filter, string output)
{
    Directory.CreateDirectory(output);
    var targets = provider.Files.Keys
        .Where(key => key.Contains(filter, StringComparison.OrdinalIgnoreCase) &&
                      key.EndsWith(".uasset", StringComparison.OrdinalIgnoreCase))
        .OrderBy(key => key)
        .ToArray();
    Console.WriteLine($"匹配 {targets.Length} 个资源");

    var manifest = new List<Dictionary<string, object>>();
    foreach (var asset in targets)
    {
        try
        {
            var texture = provider.LoadPackage(asset).GetExports().OfType<UTexture2D>().FirstOrDefault();
            if (texture is null)
            {
                continue;
            }

            var mip = texture.GetMip(0);
            var data = mip.BulkData.Data ?? mip.BulkData.ReadDataOnce(false);
            var format = ToFormat(texture.Format);
            if (format is null || data is null)
            {
                Console.WriteLine($"跳过 {Path.GetFileName(asset)}（{texture.Format}）");
                continue;
            }

            var pixels = new BcDecoder().DecodeRaw(data, mip.SizeX, mip.SizeY, format.Value);
            var name = Path.GetFileNameWithoutExtension(asset);
            var file = Path.Combine(output, name + ".png");
            PngWriter.Write(file, pixels, mip.SizeX, mip.SizeY);
            manifest.Add(new Dictionary<string, object>
            {
                ["asset"] = asset,
                ["file"] = Path.GetFileName(file),
                ["width"] = mip.SizeX,
                ["height"] = mip.SizeY,
                ["format"] = texture.Format.ToString(),
            });
            Console.WriteLine($"导出 {name} {mip.SizeX}x{mip.SizeY}");
        }
        catch (Exception error)
        {
            Console.WriteLine($"失败 {Path.GetFileName(asset)}：{error.Message}");
        }
    }

    var json = JsonSerializer.Serialize(
        manifest,
        new JsonSerializerOptions
        {
            WriteIndented = true,
            Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping,
        });
    File.WriteAllText(Path.Combine(output, "manifest.json"), json + "\n");
    Console.WriteLine($"完成 {manifest.Count} 张");
}

static CompressionFormat? ToFormat(EPixelFormat format) => format switch
{
    EPixelFormat.PF_DXT1 => CompressionFormat.Bc1,
    EPixelFormat.PF_DXT3 => CompressionFormat.Bc2,
    EPixelFormat.PF_DXT5 => CompressionFormat.Bc3,
    EPixelFormat.PF_BC7 => CompressionFormat.Bc7,
    _ => null,
};

static string Read(FStructFallback row, string name)
{
    var property = row.Properties.FirstOrDefault(item => item.Name.Text == name);
    return property?.Tag?.GenericValue?.ToString() ?? string.Empty;
}

static (string Command, Dictionary<string, string> Values)? ParseArgs(string[] argv)
{
    if (argv.Length < 1)
    {
        return null;
    }

    var values = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
    for (var i = 1; i + 1 < argv.Length; i += 2)
    {
        values[argv[i].TrimStart('-')] = argv[i + 1];
    }
    return (argv[0], values);
}
