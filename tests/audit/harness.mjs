import { build, stop } from 'esbuild';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

// Narrow dependency doubles adapted from the audit. The application module
// and real Zod are bundled unmodified; no actual database or mail is used.
const stubs = {
  "@/db": "export const db=new Proxy({}, {get(_,key){if(key==='then')return undefined;const controller=globalThis.__tasally?.db;if(!controller || !(key in controller))throw new Error('Unexpected database operation: '+String(key));const value=controller[key];return typeof value==='function'?value.bind(controller):value}});\nconst table=name=>new Proxy({__table:name,$inferSelect:{}},{get(target,key){return key in target?target[key]:name+'.'+String(key)}});\nexport const users=table(\"users\");\nexport const accounts=table(\"accounts\");\nexport const sessions=table(\"sessions\");\nexport const verificationTokens=table(\"verification_tokens\");\nexport const guestProfiles=table(\"guest_profiles\");\nexport const gameResults=table(\"game_results\");\nexport const gameEvents=table(\"game_events\");\nexport const identities=table(\"identities\");\nexport const groups=table(\"groups\");\nexport const groupMembers=table(\"group_members\");\nexport const groupInvites=table(\"group_invites\");\nexport const groupGameResults=table(\"group_game_results\");\nexport const groupMemberTotals=table(\"group_member_totals\");\nexport const globalGameResults=table(\"global_game_results\");\nexport const globalPlayerTotals=table(\"global_player_totals\");\nexport const paymentOrders=table(\"payment_orders\");\nexport const billingOrders=table(\"billing_orders\");\nexport const rateLimits=table(\"rate_limits\");\nexport const crosswordProgress=table(\"crossword_progress\");\nexport const presenceSessions=table(\"presence_sessions\");\nexport const themeSettings=table(\"theme_settings\");\nexport const rankedRounds=table(\"ranked_rounds\");\nexport const schema={}; export default {db};",
  "@/lib/auth": "export async function auth(){return globalThis.__tasally?.session ?? null}\nexport const handlers={GET(){},POST(){}}; export default {auth,handlers};",
  "next/headers": "export async function cookies(){const jar=globalThis.__tasally?.cookies || {};return {get:name=>Object.hasOwn(jar,name)?{name,value:jar[name]}:undefined,getAll:()=>Object.entries(jar).map(([name,value])=>({name,value}))}} export async function headers(){return new Headers(globalThis.__tasally?.headers || {})}",
  "next/server": "export class NextRequest extends Request {constructor(input,init){super(input,init);this.nextUrl=new URL(this.url)}} export class NextResponse extends Response {static json(body,init){return Response.json(body,init)} static redirect(url,status=307){return Response.redirect(String(url),status)} static next(){return new Response(null)}}",
  "drizzle-orm": "export const eq=(...args)=>({op:'eq',args});\nexport const ne=(...args)=>({op:'ne',args});\nexport const and=(...args)=>({op:'and',args});\nexport const or=(...args)=>({op:'or',args});\nexport const gt=(...args)=>({op:'gt',args});\nexport const gte=(...args)=>({op:'gte',args});\nexport const lt=(...args)=>({op:'lt',args});\nexport const lte=(...args)=>({op:'lte',args});\nexport const inArray=(...args)=>({op:'inArray',args});\nexport const desc=(...args)=>({op:'desc',args});\nexport const asc=(...args)=>({op:'asc',args});\nexport const count=(...args)=>({op:'count',args});\nexport const isNull=(...args)=>({op:'isNull',args});\nexport const isNotNull=(...args)=>({op:'isNotNull',args});\nexport const relations=(...args)=>({op:'relations',args});\nexport const sql=(strings,...values)=>({strings:Array.from(strings),values}); sql.raw=text=>({strings:[text],values:[]});sql.join=parts=>({strings:[],values:parts});",
  "@/lib/rateLimit": "export const RATE_LIMITS=Object.fromEntries(['REGISTER','RESULTS','LOGIN','LINK_GUEST','DEFAULT_WRITE','IDENTITY_FIND','GROUP_CREATE','GROUP_INVITE','GROUP_RESULTS','GROUP_LEADERBOARD','LEADERBOARD','ACCOUNT_DELETE','HEARTBEAT','PRESENCE_HEARTBEAT','TELEMETRY'].map(key=>[key,{max:5,windowSeconds:60}]));export async function checkRateLimit(){return globalThis.__tasally?.rateLimit ?? {allowed:true,remaining:99,resetAt:new Date(Date.now()+60000)}} export function rateLimitResponse(){return Response.json({error:'Too many requests'},{status:429})} export const buildRateLimitKey=(...parts)=>parts.join(':');export const getClientIP=()=> '203.0.113.7';",
  "@/lib/observability": "export const createRequestTimer=()=>({elapsed:()=>0});export const logRequestMetrics=()=>{};export const trackDbQuery=()=>{};export const logRateLimitHit=()=>{};export const logError=()=>{};",
  "@/utils/offlineSyncQueue": "function queue(){return globalThis.__tasally.queue ??= []}\nexport async function enqueue(endpoint,method,body,headers){const item={endpoint,method,body,headers};queue().push(item);return item}\nexport async function dequeue(){return null} export async function getAll(){return queue()} export async function clear(){queue().length=0}",
  "./offlineSyncQueue": "function queue(){return globalThis.__tasally.queue ??= []}\nexport async function enqueue(endpoint,method,body,headers){const item={endpoint,method,body,headers};queue().push(item);return item}\nexport async function dequeue(){return null} export async function getAll(){return queue()} export async function clear(){queue().length=0}",
  "bcrypt": "export async function hash(value){return 'test-hash:'+value} export async function compare(value,hashed){return hashed==='test-hash:'+value} export default {hash,compare};",
  "@/server/http": "export function ok(data,init){return Response.json({ok:true,data},init)} export function fail(status,code,message){return Response.json({ok:false,error:{code,message}},{status})} export function handleApiError(error){return fail(500,'INTERNAL',String(error?.message||error))}",
  "next-auth/react": "export const useSession=()=>({data:null,status:'unauthenticated'});export function signIn(){throw new Error('Not implemented in unit fixture')} export function signOut(){throw new Error('Not implemented in unit fixture')}",
  "next-auth": "export async function auth(){return globalThis.__tasally?.session ?? null}\nexport const handlers={GET(){},POST(){}}; export default {auth,handlers};"
};
export async function loadRepoModule(entry) {
  const directory = await mkdtemp(join(tmpdir(), 'tasally-audit-'));
  try {
    const result = await build({
      entryPoints: [resolve(entry)], absWorkingDir: process.cwd(),
      bundle: true, write: false, format: 'esm', platform: 'node', target: 'node22',
      logLevel: 'silent', jsx: 'automatic',
      define: { 'process.env.NODE_ENV': '"test"' },
      plugins: [{name:'audit-isolation', setup(builder) {
        builder.onResolve({filter:/.*/}, args => Object.hasOwn(stubs,args.path) ? {path:args.path,namespace:'audit-stub'} : undefined);
        builder.onLoad({filter:/.*/,namespace:'audit-stub'}, args => ({contents:stubs[args.path],loader:'js'}));
      }}],
    });
    const file = join(directory, 'module.mjs');
    await writeFile(file,result.outputFiles[0].text);
    return await import(pathToFileURL(file).href);
  } finally {
    stop();
    await rm(directory,{recursive:true,force:true});
  }
}
export function installGlobals(t, values) {
  const old = Object.entries(values).map(([key,value]) => {
    const descriptor = Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{configurable:true,writable:true,value});
    return [key,descriptor];
  });
  t.after(()=>{for(const [key,descriptor] of old) {
    if(descriptor) Object.defineProperty(globalThis,key,descriptor); else delete globalThis[key];
  }});
}
export function installStorage(t, seed = {}) {
  class Storage {
    constructor(values){Object.assign(this,values)}
    getItem(key){return Object.hasOwn(this,key)?this[key]:null}
    setItem(key,value){this[key]=String(value)}
    removeItem(key){delete this[key]}
    clear(){for(const key of Object.keys(this))delete this[key]}
    key(index){return Object.keys(this)[index]??null}
    get length(){return Object.keys(this).length}
  }
  const storage=new Storage(seed), sessionStorage=new Storage({});
  const window={localStorage:storage,sessionStorage,addEventListener(){},removeEventListener(){},dispatchEvent(){return true},matchMedia:()=>({matches:false,addEventListener(){},removeEventListener(){}})};
  installGlobals(t,{localStorage:storage,sessionStorage,window});
  return storage;
}
