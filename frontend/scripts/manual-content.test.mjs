import {test} from 'node:test';
import assert from 'node:assert/strict';
import {articles,allowedArticles,searchArticles} from '../src/shared/manual/content.js';
import {filipinoTours} from '../src/shared/tutorials/filipino.js';
test('all manual topics contain complete English and Filipino procedures',()=>{
 assert.equal(new Set(articles.map(a=>a.id)).size,articles.length);
 for(const a of articles){assert.ok(a.steps.length>=4,a.id);for(const part of [a.title,a.purpose,a.before,...a.steps,a.result,a.problem])for(const lang of ['en','fil'])assert.ok(part[lang]?.trim(),a.id+' '+lang);assert.ok(articles.some(other=>other.id===a.next));}
});
test('role-aware topics do not expose decision or administrative actions to guards',()=>{
 for(const role of ['ADMIN','GUARD','REGISTRAR','DISCIPLINE'])assert.ok(allowedArticles(role).some(a=>a.id==='roles'));
 for(const id of ['review','semester','accounts','validation'])assert.ok(!allowedArticles('GUARD').some(a=>a.id===id));
 assert.ok(!allowedArticles('ADMIN').some(a=>a.id==='review'));
 assert.ok(allowedArticles('DISCIPLINE').some(a=>a.id==='review'));
 assert.ok(!allowedArticles('REGISTRAR').some(a=>a.id==='report'));
});
test('search handles both languages and exact application labels',()=>{
 assert.ok(searchArticles('GUARD','Submit report').some(a=>a.id==='report'));
 assert.ok(searchArticles('ADMIN','larawan').some(a=>a.id==='edit'));
 assert.equal(searchArticles('GUARD','zznotawordzz').length,0);
});
test('every existing tour has Filipino headings and explanations',()=>{
 for(const [key,count] of Object.entries({students:5,registration:3,rfid:3,validation:6,semester:2,overview:4,guard:3,report:3,cases:4,reports:3})){
 assert.equal(filipinoTours[key][1].length,count,key);for(const step of filipinoTours[key][1])assert.ok(step[0]&&step[1]);
 }
});
