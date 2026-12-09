import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import ts from 'typescript';
import {readFileSync} from 'node:fs';

const source=ts.transpile(readFileSync(new URL('../supabase/functions/_shared/outreach-prospect-utils.ts',import.meta.url),'utf8'),{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS});
const context={exports:{},URL};vm.runInNewContext(source,context);const {safeOfficialUrl,findPublishedOrganisationInboxes,findOfficialContactPages}=context.exports;

test('official URL validator blocks non-HTTPS, lookalike hosts and credentials',()=>{
 assert.equal(safeOfficialUrl('http://example.edu.gh/page','example.edu.gh'),null);
 assert.equal(safeOfficialUrl('https://example.edu.gh.attacker.invalid/page','example.edu.gh'),null);
 assert.equal(safeOfficialUrl('https://user:pass@example.edu.gh/page','example.edu.gh'),null);
 assert.equal(safeOfficialUrl('https://sub.example.edu.gh/page#x','example.edu.gh').hash,'');
});

test('only published generic mailto inboxes on the approved source domain are returned',()=>{
 const html='<a href="mailto:info@example.edu.gh">Info</a><a href="mailto:ama@example.edu.gh">Personal</a><a href="mailto:press@other.invalid">External</a><a href="mailto:partnerships@sub.example.edu.gh?subject=hello">Partners</a>';
 assert.deepEqual(Array.from(findPublishedOrganisationInboxes(html,'example.edu.gh')),['info@example.edu.gh','partnerships@sub.example.edu.gh']);
});

test('contact-page discovery only follows same-domain public contact links',()=>{
 const html='<a href="/contact-us">Contact</a><a href="https://other.invalid/contact">External</a><a href="https://example.edu.gh.attacker.invalid/about">Lookalike</a><a href="mailto:info@example.edu.gh">Email</a>';
 assert.deepEqual(Array.from(findOfficialContactPages(html,new URL('https://example.edu.gh/news/item'),'example.edu.gh').map(x=>x.toString())),['https://example.edu.gh/contact-us']);
});
