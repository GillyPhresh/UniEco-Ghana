import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import ts from 'typescript';
import {readFileSync} from 'node:fs';

const source=ts.transpile(readFileSync(new URL('../supabase/functions/_shared/outreach-email-status.ts',import.meta.url),'utf8'),{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS});
const context={exports:{}};vm.runInNewContext(source,context);const {labelResendEvent}=context.exports;

test('Resend send acceptance is distinct from recipient-server delivery',()=>{
 assert.equal(labelResendEvent('sent'),'Sent by Resend');
 assert.equal(labelResendEvent('delivered'),'Delivered to recipient mail server');
 assert.equal(labelResendEvent('delivery_delayed'),'Delivery delayed');
 assert.equal(labelResendEvent('bounced'),'Bounced');
 assert.equal(labelResendEvent('suppressed'),'Suppressed by Resend');
 assert.equal(labelResendEvent('unknown'),null);
});
