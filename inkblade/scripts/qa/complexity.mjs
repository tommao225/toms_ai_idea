import { glob } from 'node:fs/promises';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';

const LIMIT = 15;
const files = [];
for await (const file of glob('src/**/*.ts')) files.push(file);

const results = [];

function isFunctionLike(node) {
  return (
    ts.isFunctionDeclaration(node) ||
    ts.isFunctionExpression(node) ||
    ts.isArrowFunction(node) ||
    ts.isMethodDeclaration(node) ||
    ts.isGetAccessor(node) ||
    ts.isSetAccessor(node)
  );
}

function branchCount(node, count = 1) {
  if (isFunctionLike(node)) return count;
  if (
    ts.isIfStatement(node) ||
    ts.isForStatement(node) ||
    ts.isForInStatement(node) ||
    ts.isForOfStatement(node) ||
    ts.isWhileStatement(node) ||
    ts.isDoStatement(node) ||
    ts.isCaseClause(node) ||
    ts.isCatchClause(node) ||
    ts.isConditionalExpression(node)
  ) {
    count += 1;
  }
  if (ts.isBinaryExpression(node)) {
    const operator = node.operatorToken.kind;
    if (
      operator === ts.SyntaxKind.AmpersandAmpersandToken ||
      operator === ts.SyntaxKind.BarBarToken ||
      operator === ts.SyntaxKind.QuestionQuestionToken
    ) {
      count += 1;
    }
  }
  ts.forEachChild(node, (child) => {
    count = branchCount(child, count);
  });
  return count;
}

function functionName(node, sourceFile) {
  if (node.name?.text) return node.name.text;
  const parent = node.parent;
  if (parent && ts.isVariableDeclaration(parent)) return parent.name.getText(sourceFile);
  if (parent && ts.isPropertyAssignment(parent)) return parent.name.getText(sourceFile);
  return '<anonymous>';
}

function collect(node, sourceFile) {
  if (isFunctionLike(node)) {
    results.push({
      file: sourceFile.fileName,
      line: sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1,
      name: functionName(node, sourceFile),
      complexity: branchCount(node.body ?? node),
    });
    return;
  }
  ts.forEachChild(node, (child) => collect(child, sourceFile));
}

for (const file of files) {
  const source = ts.createSourceFile(file, await readFile(file, 'utf8'), ts.ScriptTarget.Latest, true);
  collect(source, source);
}

results.sort((a, b) => b.complexity - a.complexity);
const violations = results.filter((item) => item.complexity > LIMIT);
for (const item of results.slice(0, 12)) {
  console.log(`${String(item.complexity).padStart(2)}  ${item.file}:${item.line}  ${item.name}`);
}
if (violations.length) {
  console.error(`\n圈复杂度超过 ${LIMIT}：${violations.length} 个`);
  process.exit(1);
}
console.log(`\n圈复杂度检查通过（${results.length} 个函数，上限 ${LIMIT}）`);

