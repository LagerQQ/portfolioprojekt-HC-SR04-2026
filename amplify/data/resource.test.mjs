import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';

const source = readFileSync(new URL('./resource.ts', import.meta.url), 'utf8');
const file = ts.createSourceFile('resource.ts', source, ts.ScriptTarget.Latest, true);

function initializer(name) {
  for (const statement of file.statements) {
    if (!ts.isVariableStatement(statement)) continue;
    const declaration = statement.declarationList.declarations.find(
      (item) => item.name.getText(file) === name,
    );
    if (declaration) return declaration.initializer;
  }
  throw new Error(`Missing ${name} declaration`);
}

function property(object, name) {
  assert.ok(ts.isObjectLiteralExpression(object));
  const result = object.properties.find(
    (item) => ts.isPropertyAssignment(item) && item.name.getText(file) === name,
  );
  assert.ok(result, `Missing ${name} property`);
  return result.initializer;
}

function authorizationRules(expression) {
  assert.ok(ts.isCallExpression(expression));
  assert.ok(ts.isPropertyAccessExpression(expression.expression));
  assert.equal(expression.expression.name.text, 'authorization');
  const callback = expression.arguments[0];
  assert.ok(ts.isArrowFunction(callback));
  assert.ok(ts.isParenthesizedExpression(callback.body) || ts.isArrayLiteralExpression(callback.body));
  const array = ts.isParenthesizedExpression(callback.body) ? callback.body.expression : callback.body;
  assert.ok(ts.isArrayLiteralExpression(array));
  return array.elements.map((item) => item.getText(file).replace(/\s/g, ''));
}

const schema = initializer('schema');
const schemaCall = schema.expression.expression;
const models = schemaCall.arguments[0];

test('Devices and Telemetry permit only their Cognito owner, without a public API key', () => {
  for (const name of ['Devices', 'Telemetry']) {
    assert.deepEqual(authorizationRules(property(models, name)), ['allow.owner()']);
  }
  assert.doesNotMatch(source, /\b(publicApiKey|apiKeyAuthorizationMode)\b/);
});

test('all five Lambda resources retain query and mutation IAM access', () => {
  assert.deepEqual(authorizationRules(schema), [
    "allow.resource(graphqlIoTCoreTelemetry).to(['query','mutate'])",
    "allow.resource(graphqlIoTCoreStatus).to(['query','mutate'])",
    "allow.resource(pollSmhi).to(['query','mutate'])",
    "allow.resource(updateDeviceShadow).to(['query','mutate'])",
    "allow.resource(storeDeviceShadow).to(['query','mutate'])",
  ]);
});

test('the default Data authorization mode remains Cognito userPool', () => {
  const data = initializer('data');
  const modes = property(data.arguments[0], 'authorizationModes');
  assert.equal(property(modes, 'defaultAuthorizationMode').text, 'userPool');
});
