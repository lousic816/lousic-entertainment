/* Lousic Appwrite compatibility bridge.
 * Keeps the existing public pages running while their Supabase-style calls
 * are redirected to Appwrite. No Supabase credentials are used here.
 */
import { Client, Account, TablesDB, Storage, ID, Query } from "https://cdn.jsdelivr.net/npm/appwrite@17.0.0/+esm";

const cfg = window.LOUSIC_CONFIG || {};
if (!cfg.appwriteEndpoint || !cfg.appwriteProjectId || !cfg.appwriteDatabaseId) {
  throw new Error("Lousic Appwrite configuration is incomplete.");
}
const client = new Client().setEndpoint(cfg.appwriteEndpoint).setProject(cfg.appwriteProjectId);
const account = new Account(client);
const tables = new TablesDB(client);
const storage = new Storage(client);
const databaseId = cfg.appwriteDatabaseId;
const bucketFor = name => /audio|music-submissions/i.test(String(name)) ? cfg.audioBucketId : cfg.imagesBucketId;
const fileMapKey = "lousic-appwrite-file-map";
const fileMap = (() => { try { return JSON.parse(localStorage.getItem(fileMapKey) || "{}"); } catch { return {}; } })();
const saveFileMap = () => { try { localStorage.setItem(fileMapKey, JSON.stringify(fileMap)); } catch {} };
const now = () => new Date().toISOString();
const clean = row => { const x={...row}; delete x.$id; delete x.$createdAt; delete x.$updatedAt; delete x.$permissions; delete x.$databaseId; delete x.$tableId; return x; };
const normalizeUser = u => u ? ({...u,id:u.$id,user_metadata:{username:u.name||"",display_name:u.name||"",avatar_url:""}}) : null;
const asId = v => String(v);
const queryFor = f => {
  const q=[];
  for (const x of f.filters) {
    if (x.op==="eq") q.push(Query.equal(x.key==="id"?"$id":x.key,x.value));
    else if (x.op==="neq") q.push(Query.notEqual(x.key,x.value));
    else if (x.op==="in") q.push(Query.equal(x.key==="id"?"$id":x.key,x.value));
    else if (x.op==="gt") q.push(Query.greaterThan(x.key,x.value));
    else if (x.op==="gte") q.push(Query.greaterThanEqual(x.key,x.value));
    else if (x.op==="lt") q.push(Query.lessThan(x.key,x.value));
    else if (x.op==="lte") q.push(Query.lessThanEqual(x.key,x.value));
  }
  for (const x of f.sorts) q.push(x.asc ? Query.orderAsc(x.key) : Query.orderDesc(x.key));
  if (f.limitValue != null) q.push(Query.limit(Math.min(100,Math.max(1,f.limitValue))));
  if (f.offsetValue) q.push(Query.offset(f.offsetValue));
  return q;
};
class QueryBuilder {
  constructor(table, action="select", payload=null) {
    this.table=table; this.action=action; this.payload=payload;
    this.filters=[]; this.sorts=[]; this.limitValue=null; this.offsetValue=0;
    this.wantSingle=false; this.wantMaybeSingle=false; this.returning=false;
  }
  select(){ this.returning=true; return this; }
  insert(data){ this.action="insert"; this.payload=data; return this; }
  upsert(data){ this.action="upsert"; this.payload=data; return this; }
  update(data){ this.action="update"; this.payload=data; return this; }
  delete(){ this.action="delete"; return this; }
  eq(key,value){this.filters.push({op:"eq",key,value});return this;}
  neq(key,value){this.filters.push({op:"neq",key,value});return this;}
  in(key,value){this.filters.push({op:"in",key,value});return this;}
  gt(key,value){this.filters.push({op:"gt",key,value});return this;}
  gte(key,value){this.filters.push({op:"gte",key,value});return this;}
  lt(key,value){this.filters.push({op:"lt",key,value});return this;}
  lte(key,value){this.filters.push({op:"lte",key,value});return this;}
  order(key,opts={}){this.sorts.push({key,asc:opts.ascending!==false});return this;}
  limit(n){this.limitValue=n;return this;}
  range(a,b){this.offsetValue=a;this.limitValue=b-a+1;return this;}
  single(){this.wantSingle=true;return this;}
  maybeSingle(){this.wantMaybeSingle=true;return this;}
  then(resolve,reject){return this.run().then(resolve,reject);}
  async run(){
    try {
      if (this.action==="select") {
        const result=await tables.listRows({databaseId,tableId:this.table,queries:queryFor(this),total:true});
        const rows=(result.rows||[]).map(r=>({...clean(r),id:r.$id}));
        const data=this.wantSingle?rows[0]||null:this.wantMaybeSingle?(rows[0]||null):rows;
        return {data,error:null,count:result.total??rows.length};
      }
      if (this.action==="insert" || this.action==="upsert") {
        const arr=Array.isArray(this.payload)?this.payload:[this.payload];
        const created=[];
        for (const item of arr) {
          const row={...item};
          const id=row.id!=null?asId(row.id):ID.unique(); delete row.id;
          if (this.action==="upsert") {
            try { await tables.getRow({databaseId,tableId:this.table,rowId:id}); created.push(await tables.updateRow({databaseId,tableId:this.table,rowId:id,data:row})); }
            catch { created.push(await tables.createRow({databaseId,tableId:this.table,rowId:id,data:row})); }
          } else created.push(await tables.createRow({databaseId,tableId:this.table,rowId:id,data:row}));
        }
        return {data:this.returning?created.map(r=>({...clean(r),id:r.$id})):null,error:null};
      }
      const result=await tables.listRows({databaseId,tableId:this.table,queries:queryFor(this),total:true});
      const rows=result.rows||[];
      if (this.action==="update") {
        const changed=[];
        for (const row of rows) changed.push(await tables.updateRow({databaseId,tableId:this.table,rowId:row.$id,data:this.payload}));
        return {data:this.returning?changed.map(r=>({...clean(r),id:r.$id})):null,error:null};
      }
      if (this.action==="delete") {
        for (const row of rows) await tables.deleteRow({databaseId,tableId:this.table,rowId:row.$id});
        return {data:this.returning?rows.map(r=>({...clean(r),id:r.$id})):null,error:null};
      }
      return {data:null,error:null};
    } catch(e) {
      console.error("Appwrite database error:",this.table,e);
      return {data:null,error:{message:e.message||"Appwrite request failed",code:e.code}};
    }
  }
}
const authListeners=new Set();
const notify=async event=>{let session=null,user=null;try{session=await account.getSession({sessionId:"current"});user=await account.get();}catch{}for(const fn of authListeners){try{fn(event,session?{user:normalizeUser(user),access_token:session.secret}:null);}catch{}}};
const auth={
  async getSession(){try{const [user,session]=await Promise.all([account.get(),account.getSession({sessionId:"current"})]);return {data:{session:{user:normalizeUser(user),access_token:session.secret}},error:null};}catch{return {data:{session:null},error:null};}},
  async getUser(){try{return {data:{user:normalizeUser(await account.get())},error:null};}catch(e){return {data:{user:null},error:e};}},
  async signInWithPassword({email,password}){try{const s=await account.createEmailPasswordSession({email,password});await notify("SIGNED_IN");return {data:{session:{...s,user:normalizeUser(await account.get())},user:normalizeUser(await account.get())},error:null};}catch(error){return {data:{session:null,user:null},error};}},
  async signUp({email,password,options={}}){try{const u=await account.create({userId:ID.unique(),email,password,name:options.data?.display_name||options.data?.username||email.split("@")[0]});const session=await account.createEmailPasswordSession({email,password});await notify("SIGNED_IN");return {data:{user:normalizeUser(u),session:{...session,user:normalizeUser(u)}},error:null};}catch(error){return {data:{user:null,session:null},error};}},
  async signOut(){try{await account.deleteSession({sessionId:"current"});await notify("SIGNED_OUT");return {error:null};}catch(error){return {error};}},
  onAuthStateChange(fn){authListeners.add(fn);this.getSession().then(x=>fn("INITIAL_SESSION",x.data.session));return {data:{subscription:{unsubscribe:()=>authListeners.delete(fn)}}};},
  async updateUser(data){try{const user=await account.updateName({name:data.data?.display_name||data.name||""});return {data:{user:normalizeUser(user)},error:null};}catch(error){return {data:{user:null},error};}},
  async resetPasswordForEmail(email,opts={}){try{await account.createRecovery({email,url:opts.redirectTo||location.origin+location.pathname});return {data:{},error:null};}catch(error){return {data:{},error};}}
};
const storageApi={
  from(bucket){return {
    getPublicUrl(path){const id=fileMap[path]||path;const bid=bucketFor(path||bucket);return {data:{publicUrl:cfg.appwriteEndpoint+"/storage/buckets/"+bid+"/files/"+id+"/view?project="+cfg.appwriteProjectId}};},
    async upload(path,file,opts={}){try{const bid=(/^audio\\//i.test(path)||String(file.type||"").startsWith("audio/"))?cfg.audioBucketId:cfg.imagesBucketId;const result=await storage.createFile({bucketId:bid,fileId:ID.unique(),file,permissions:['read("any")','update("user:dc7cb6ec-2ecd-4518-995b-47c46585a5b2")','delete("user:dc7cb6ec-2ecd-4518-995b-47c46585a5b2")']});fileMap[path]=result.$id;saveFileMap();return {data:{path},error:null};}catch(error){return {data:null,error};}},
    async download(path){try{const id=fileMap[path]||path;const bid=bucketFor(path||bucket);const response=await fetch(cfg.appwriteEndpoint+"/storage/buckets/"+bid+"/files/"+id+"/download?project="+cfg.appwriteProjectId,{credentials:"include"});if(!response.ok)throw new Error("File download failed.");return {data:await response.blob(),error:null};}catch(error){return {data:null,error};}},
    async remove(paths){try{for(const path of paths){const id=fileMap[path]||path;await storage.deleteFile({bucketId:bucketFor(bucket),fileId:id});delete fileMap[path];}saveFileMap();return {data:paths,error:null};}catch(error){return {data:null,error};}}
  };},
  async createBucketFile(bucket,file){return storage.createFile({bucketId:bucket,fileId:ID.unique(),file});}
};
async function rpc(name,args={}) {
  try {
    if(name==="is_listener_username_available"){
      const result=await tables.listRows({databaseId,tableId:"listener_profiles",queries:[Query.equal("username",String(args.p_username||"").toLowerCase()),Query.limit(1)]});
      return {data:(result.rows||[]).length===0,error:null};
    }
    if(name==="is_lousic_admin"){
      const u=await account.get();
      const result=await tables.listRows({databaseId,tableId:"admin_users",queries:[Query.equal("user_id",u.$id),Query.limit(1)]});
      return {data:(result.rows||[]).length>0,error:null};
    }
    const field=name==="increment_news_view"?"view_count":name==="increment_song_download"?"download_count":"stream_count";
    const table=name==="increment_news_view"?"news":"songs";
    const id=asId(name==="increment_news_view"?args.p_news_id:args.p_song_id);
    const row=await tables.getRow({databaseId,tableId:table,rowId:id});
    await tables.updateRow({databaseId,tableId:table,rowId:id,data:{[field]:Number(row[field]||0)+1}});
    return {data:null,error:null};
  } catch(error){return {data:null,error};}
}
window.LOUSIC_APPWRITE={client,account,tables,storage,ID,Query};
window.supabase={createClient:()=>({from:(table)=>new QueryBuilder(table),auth,storage:storageApi,rpc})};
console.info("Lousic connected to Appwrite.");
