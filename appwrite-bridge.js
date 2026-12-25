/* Lousic Appwrite compatibility bridge.
   Existing site modules keep their Supabase-style interface while all requests
   are sent to Appwrite TablesDB, Account and Storage. */
const { Client, Account, TablesDB, Storage, ID, Query, Permission, Role } = window.Appwrite || {};
if (!Client || !TablesDB) throw new Error("The Appwrite browser SDK did not load correctly.");

const cfg = window.LOUSIC_CONFIG || {};
if (!cfg.appwriteEndpoint || !cfg.appwriteProjectId || !cfg.appwriteDatabaseId) {
  throw new Error("Lousic Appwrite configuration is incomplete.");
}
const client = new Client().setEndpoint(cfg.appwriteEndpoint).setProject(cfg.appwriteProjectId);
const account = new Account(client);
const tables = new TablesDB(client);
const storage = new Storage(client);
const databaseId = cfg.appwriteDatabaseId;
const adminId = cfg.adminUserId || "";
const fileMapKey = "lousic-appwrite-file-map";
const fileMap = (() => { try { return JSON.parse(localStorage.getItem(fileMapKey) || "{}"); } catch { return {}; } })();
let generatedId = 0;
const now = () => new Date().toISOString();
const tableName = name => name === "song_stream_events" ? "stream_events" : name;
const cleanSystem = row => {
  const x = { ...row };
  delete x.$sequence; delete x.$createdAt; delete x.$updatedAt;
  delete x.$permissions; delete x.$databaseId; delete x.$tableId;
  x.id = String(row.$id);
  if (row.$tableId === "stream_events") x.streamed_at = row.played_at;
  return x;
};
const castValue = (key, value) => {
  if (value == null) return value;
  if (["song_id","album_id","artist_profile_id","user_id","voter_id","parent_comment_id"].includes(key)) {
    return Array.isArray(value) ? value.map(String) : String(value);
  }
  return value;
};
const cleanData = (table, input) => {
  const row = { ...(input || {}) };
  delete row.$id; delete row.$createdAt; delete row.$updatedAt;
  delete row.$permissions; delete row.$databaseId; delete row.$tableId;
  if (row.id != null) delete row.id;
  if (table === "song_stream_events" && row.streamed_at != null) {
    row.played_at = row.streamed_at;
    delete row.streamed_at;
  }
  for (const key of Object.keys(row)) row[key] = castValue(key, row[key]);
  if (["artist_profile_songs","verified_artists","song_comments","music_submissions","problem_reports","song_fan_votes","artists","upcoming_releases","artist_of_week"].includes(table) && !row.created_at) row.created_at = now();
  if (table === "homepage_sections" && !row.updated_at) row.updated_at = now();
  if (table === "homepage_sections" && row.visible == null) row.visible = true;
  if (table === "homepage_sections" && row.display_order == null) row.display_order = 0;
  if (table === "release_subscribers") {
    if (!row.subscribed_at) row.subscribed_at = now();
    if (!row.source) row.source = "website";
    if (row.active == null) row.active = true;
  }
  if (table === "problem_reports" && !row.status) row.status = "open";
  if (table === "music_submissions" && !row.status) row.status = "pending";
  if (table === "song_comments" && row.approved == null) row.approved = false;
  if (table === "listener_profiles") {
    if (!row.created_at) row.created_at = now();
    if (!row.updated_at) row.updated_at = now();
  }
  if (table === "songs") {
    if (!row.created_at) row.created_at = now();
    if (row.stream_count == null) row.stream_count = 0;
    if (row.download_count == null) row.download_count = 0;
  }
  if (table === "albums" && !row.created_at) row.created_at = now();
  return row;
};
const newRowId = table => {
  if (["profiles","listener_profiles","admin_users"].includes(table)) return ID.unique();
  if (table === "homepage_sections") return "section_" + (++generatedId);
  if (table === "verified_artists") return "verified_" + Date.now() + (++generatedId);
  if (table === "stream_events") return ID.unique();
  return String(Date.now()) + String(++generatedId).padStart(2,"0");
};
const normalizeKey = key => key === "streamed_at" ? "played_at" : key;
const queryValue = (key,value) => castValue(normalizeKey(key),value);
const toQuery = filters => {
  const q = [];
  for (const f of filters) {
    if (f.key === "id") continue;
    const key = normalizeKey(f.key), value = queryValue(key,f.value);
    if (f.op === "eq") q.push(Query.equal(key,Array.isArray(value)?value:[value]));
    else if (f.op === "neq") q.push(Query.notEqual(key,value));
    else if (f.op === "in") q.push(Query.equal(key,Array.isArray(value)?value:[value]));
    else if (f.op === "gt") q.push(Query.greaterThan(key,value));
    else if (f.op === "gte") q.push(Query.greaterThanEqual(key,value));
    else if (f.op === "lt") q.push(Query.lessThan(key,value));
    else if (f.op === "lte") q.push(Query.lessThanEqual(key,value));
    else if (f.op === "contains") q.push(Query.contains(key,value));
    else if (f.op === "search") q.push(Query.search(key,String(value)));
    else if (f.op === "isnull") q.push(value ? Query.isNull(key) : Query.isNotNull(key));
  }
  return q;
};
const matches = (row,filters) => filters.every(f => {
  const key = f.key === "id" ? "id" : normalizeKey(f.key);
  const a = row[key], b = queryValue(key,f.value);
  if (f.op === "eq") return String(a) === String(b);
  if (f.op === "neq") return String(a) !== String(b);
  if (f.op === "in") return (Array.isArray(b)?b:[b]).some(v=>String(a)===String(v));
  if (f.op === "gt") return a > b;
  if (f.op === "gte") return a >= b;
  if (f.op === "lt") return a < b;
  if (f.op === "lte") return a <= b;
  if (f.op === "contains") return Array.isArray(a) ? a.includes(b) : String(a ?? "").includes(String(b));
  if (f.op === "search") return String(a ?? "").toLowerCase().includes(String(b).toLowerCase());
  if (f.op === "isnull") return b ? a == null : a != null;
  return true;
});
async function fetchRows(table, filters, sorts, requestedLimit, requestedOffset) {
  const target = tableName(table);
  const idEq = filters.find(f => f.key === "id" && f.op === "eq");
  const idIn = filters.find(f => f.key === "id" && f.op === "in");
  let raw = [];
  let totalAvailable = 0;
  if (idEq || idIn) {
    const ids = idEq ? [idEq.value] : (Array.isArray(idIn.value) ? idIn.value : [idIn.value]);
    for (const id of ids) {
      try { raw.push(await tables.getRow({ databaseId, tableId: target, rowId: String(id) })); } catch {}
    }
  } else {
    const desired = Math.min(5000, Math.max(1, requestedLimit == null ? 100 : requestedLimit));
    let offset = Math.max(0, requestedOffset || 0);
    while (raw.length < desired) {
      const batchSize = Math.min(100, desired - raw.length);
      const q = toQuery(filters);
      for (const s of sorts) {
        if (s.key !== "id") q.push(s.asc ? Query.orderAsc(normalizeKey(s.key)) : Query.orderDesc(normalizeKey(s.key)));
      }
      q.push(Query.limit(batchSize));
      if (offset) q.push(Query.offset(offset));
      const result = await tables.listRows({ databaseId, tableId: target, queries: q, total: true });
      if (!totalAvailable) totalAvailable = result.total || 0;
      const batch = result.rows || [];
      raw.push(...batch);
      if (batch.length < batchSize) break;
      offset += batch.length;
    }
  }
  let rows = raw.map(cleanSystem).filter(r => matches(r,filters));
  for (const s of sorts) {
    rows.sort((a,b) => {
      const av=a[s.key], bv=b[s.key];
      const numericStrings=typeof av==="string"&&typeof bv==="string"&&/^\d+$/.test(av)&&/^\d+$/.test(bv);
      const cmp = av == null ? (bv == null ? 0 : -1) : bv == null ? 1 : (typeof av === "number" && typeof bv === "number" || numericStrings ? Number(av)-Number(bv) : String(av).localeCompare(String(bv)));
      return s.asc ? cmp : -cmp;
    });
  }
  const total = totalAvailable || rows.length;
  const offset = Math.max(0,requestedOffset || 0);
  const limit = requestedLimit == null ? 100 : requestedLimit;
  const start = (idEq || idIn) ? offset : 0;
  return { rows: rows.slice(start, start + limit), total };
}
class QueryBuilder {
  constructor(table) {
    this.table = table; this.action = "select"; this.payload = null; this.options = {};
    this.filters = []; this.sorts = []; this.limitValue = null; this.offsetValue = 0;
    this.wantSingle = false; this.wantMaybeSingle = false; this.returning = false;
  }
  select(){ this.returning = true; return this; }
  insert(data){ this.action="insert"; this.payload=data; return this; }
  upsert(data,options={}){ this.action="upsert"; this.payload=data; this.options=options||{}; return this; }
  update(data){ this.action="update"; this.payload=data; return this; }
  delete(){ this.action="delete"; return this; }
  eq(key,value){ this.filters.push({op:"eq",key,value}); return this; }
  neq(key,value){ this.filters.push({op:"neq",key,value}); return this; }
  in(key,value){ this.filters.push({op:"in",key,value}); return this; }
  gt(key,value){ this.filters.push({op:"gt",key,value}); return this; }
  gte(key,value){ this.filters.push({op:"gte",key,value}); return this; }
  lt(key,value){ this.filters.push({op:"lt",key,value}); return this; }
  lte(key,value){ this.filters.push({op:"lte",key,value}); return this; }
  contains(key,value){ this.filters.push({op:"contains",key,value}); return this; }
  ilike(key,value){ this.filters.push({op:"search",key,value:String(value).replace(/%/g,"")}); return this; }
  is(key,value){ this.filters.push({op:"isnull",key,value:value==null}); return this; }
  not(key,operator,value){ this.filters.push({op:operator==="is"?"isnull":"neq",key,value}); return this; }
  order(key,opts={}){ this.sorts.push({key,asc:opts.ascending!==false}); return this; }
  limit(n){ this.limitValue=n; return this; }
  range(a,b){ this.offsetValue=a; this.limitValue=b-a+1; return this; }
  single(){ this.wantSingle=true; return this; }
  maybeSingle(){ this.wantMaybeSingle=true; return this; }
  then(resolve,reject){ return this.run().then(resolve,reject); }
  async run(){
    try {
      const table = this.table;
      if (this.action === "select") {
        const result = await fetchRows(table,this.filters,this.sorts,this.limitValue,this.offsetValue);
        const data = this.wantSingle || this.wantMaybeSingle ? (result.rows[0] || null) : result.rows;
        if (this.wantSingle && !data) return {data:null,error:{message:"No matching row found."},count:0};
        return {data,error:null,count:result.total};
      }
      if (this.action === "insert" || this.action === "upsert") {
        const items = Array.isArray(this.payload) ? this.payload : [this.payload];
        const saved = [];
        for (const original of items) {
          const item = { ...(original || {}) };
          const explicitId = item.id != null ? String(item.id) : null;
          const conflictKeys = String(this.options.onConflict || "").split(",").map(x=>x.trim()).filter(Boolean);
          let existing = null;
          if (explicitId) {
            try { existing = await tables.getRow({databaseId,tableId:tableName(table),rowId:explicitId}); } catch {}
          } else if (this.action === "upsert" && conflictKeys.length) {
            const q = conflictKeys.map(k => Query.equal(k,[castValue(k,item[k])]));
            const found = await tables.listRows({databaseId,tableId:tableName(table),queries:[...q,Query.limit(1)]});
            existing = (found.rows || [])[0] || null;
          }
          if (existing && this.action === "upsert" && this.options.ignoreDuplicates) continue;
          const data = cleanData(table,item);
          let result;
          if (existing && this.action === "upsert") {
            result = await tables.updateRow({databaseId,tableId:tableName(table),rowId:existing.$id,data});
          } else {
            const rowId = explicitId || newRowId(table);
            if (data.legacy_id == null && /^\d+$/.test(rowId)) data.legacy_id = Number(rowId);
            // Public catalogue rows must explicitly grant anonymous read access.
            // Appwrite rows created without permissions can inherit a private owner-only
            // ACL, which makes a newly uploaded song invisible to public visitors.
            const permissions = table === "songs" || table === "albums" ? [
              Permission.read(Role.any()),
              Permission.update(Role.user(adminId)),
              Permission.delete(Role.user(adminId))
            ] : ["profiles","listener_profiles"].includes(table) ? [
              Permission.read(Role.any()),
              Permission.update(Role.user(rowId)),
              Permission.delete(Role.user(rowId))
            ] : undefined;
            result = await tables.createRow({databaseId,tableId:tableName(table),rowId,data,permissions});
          }
          saved.push(cleanSystem(result));
        }
        const data = this.returning ? (this.wantSingle || this.wantMaybeSingle ? (saved[0] || null) : saved) : null;
        return {data,error:null,count:saved.length};
      }
      const found = await fetchRows(table,this.filters,this.sorts,this.limitValue,this.offsetValue);
      if (!this.filters.length) return {data:null,error:{message:"A filter is required for update or delete."}};
      if (this.action === "update") {
        const changed = [];
        const data = cleanData(table,this.payload);
        for (const row of found.rows) {
          const result = await tables.updateRow({databaseId,tableId:tableName(table),rowId:row.id,data});
          changed.push(cleanSystem(result));
        }
        return {data:this.returning ? (this.wantSingle || this.wantMaybeSingle ? (changed[0]||null) : changed) : null,error:null,count:changed.length};
      }
      if (this.action === "delete") {
        for (const row of found.rows) await tables.deleteRow({databaseId,tableId:tableName(table),rowId:row.id});
        return {data:this.returning ? found.rows : null,error:null,count:found.rows.length};
      }
      return {data:null,error:null};
    } catch(error) {
      console.error("Appwrite database error:",this.table,error);
      return {data:null,error:{message:error.message||"Appwrite request failed",code:error.code}};
    }
  }
}
const toUser = user => user ? ({...user,id:user.$id,user_metadata:user.prefs||{}}) : null;
const authListeners = new Set();
async function currentSession() {
  // account.get() is the authoritative session check. Do not report "signed out"
  // merely because the optional session metadata request fails or is delayed.
  let user;
  try { user = await account.get(); }
  catch { return null; }
  let expiresAt = null;
  try {
    const session = await account.getSession({sessionId:"current"});
    expiresAt = session?.expire || null;
  } catch (error) {
    console.warn("Appwrite session metadata unavailable; account session is still active.", error);
  }
  return {user:toUser(user),access_token:"appwrite-session",token_type:"Bearer",expires_at:expiresAt};
}
async function notify(event) {
  const session = await currentSession();
  for (const fn of authListeners) { try { fn(event,session); } catch {} }
}
// Serialize session-changing operations. Appwrite permits only one current
// browser session; overlapping clicks/auth listeners can otherwise race and
// produce "Creation of a session is prohibited when a session is active."
let authMutationQueue = Promise.resolve();
function withAuthMutation(task) {
  const result = authMutationQueue.then(task, task);
  authMutationQueue = result.catch(() => {});
  return result;
}
const auth = {
  async getSession(){ const session=await currentSession(); return {data:{session},error:null}; },
  async getUser(){ try { return {data:{user:toUser(await account.get())},error:null}; } catch(error) { return {data:{user:null},error}; } },
  async signInWithPassword({email,password}) {
    return withAuthMutation(async () => {
      try {
        const active = await currentSession();
        if (active) {
          if (String(active.user?.email || "").toLowerCase() === String(email || "").trim().toLowerCase()) {
            return {data:{session:active,user:active.user},error:null};
          }
          return {data:{session:null,user:null},error:new Error("Another account is already signed in on this browser. Sign out first, then try again.")};
        }
        try {
          await account.createEmailPasswordSession({email,password});
        } catch (createError) {
          // A concurrent sign-in may have completed between the session check
          // and Appwrite's create call. Accept it only if it is the same account.
          const racedSession = await currentSession();
          if (racedSession && String(racedSession.user?.email || "").toLowerCase() === String(email || "").trim().toLowerCase()) {
            return {data:{session:racedSession,user:racedSession.user},error:null};
          }
          throw createError;
        }
        const session=await currentSession();
        if (!session) throw new Error("Appwrite accepted the sign-in but did not return an active session. Refresh and try again.");
        await notify("SIGNED_IN");
        return {data:{session,user:session.user||null},error:null};
      } catch(error){ return {data:{session:null,user:null},error}; }
    });
  },
  async signInWithOtp({email}) {
    try { const token=await account.createEmailToken({userId:ID.unique(),email}); return {data:{userId:token.userId,tokenId:token.$id},error:null}; }
    catch(error){ return {data:null,error}; }
  },
  async verifyOtp({userId,tokenId,secret}) {
    return withAuthMutation(async () => {
      try {
        const active = await currentSession();
        if (active) return {data:{session:null,user:null},error:new Error("An account is already signed in on this browser. Sign out first before verifying another account.")};
        await account.createSession({userId,secret});
        const session=await currentSession();
        await notify("SIGNED_IN");
        return {data:{session,user:session?.user||null},error:null};
      } catch(error){ return {data:{session:null,user:null},error}; }
    });
  },
  async signUp({email,password,options={}}) {
    return withAuthMutation(async () => {
    try {
      const active = await currentSession();
      if (active) return {data:{user:null,session:null},error:new Error("You are already signed in. Sign out first before creating another listener account.")};
      const meta=options.data||{}, username=String(meta.username||email.split("@")[0]).trim().toLowerCase();
      const user=await account.create({userId:ID.unique(),email,password,name:meta.display_name||username||email.split("@")[0]});
      await account.createEmailPasswordSession({email,password});
      await account.updatePrefs({prefs:meta});
      const uid=user.$id, timestamp=now();
      const perms=[Permission.read(Role.any()),Permission.update(Role.user(uid)),Permission.delete(Role.user(uid))];
      try {
        await tables.createRow({databaseId,tableId:"profiles",rowId:uid,data:{user_id:uid,username,display_name:meta.display_name||username,avatar_url:null,is_admin:false},permissions:perms});
        await tables.createRow({databaseId,tableId:"listener_profiles",rowId:uid,data:{display_name:meta.display_name||username,username,avatar_url:null,created_at:timestamp,updated_at:timestamp},permissions:perms});
      } catch(profileError){ console.warn("Listener profile setup:",profileError); }
      const session=await currentSession(); await notify("SIGNED_IN");
      return {data:{user:toUser(user),session},error:null};
    } catch(error){ return {data:{user:null,session:null},error}; }
    });
  },
  async signOut(){ return withAuthMutation(async () => { try { await account.deleteSession({sessionId:"current"}); await notify("SIGNED_OUT"); return {error:null}; } catch(error){ if (error?.code === 401 || error?.type === "user_unauthorized") return {error:null}; return {error}; } }); },
  onAuthStateChange(fn){ authListeners.add(fn); currentSession().then(session=>fn("INITIAL_SESSION",session)); return {data:{subscription:{unsubscribe:()=>authListeners.delete(fn)}}}; },
  async updateUser(input={}) {
    try {
      if (input.password) {
        await account.updatePassword({password:input.password,oldPassword:input.current_password||undefined});
      }
      if (input.data) {
        const current=await account.get();
        const prefs={...(current.prefs||{}),...input.data};
        await account.updatePrefs({prefs});
        if (input.data.display_name) await account.updateName({name:input.data.display_name});
        const uid=current.$id;
        try { await tables.updateRow({databaseId,tableId:"profiles",rowId:uid,data:{display_name:input.data.display_name||current.name,avatar_url:input.data.avatar_url||current.prefs?.avatar_url||null}}); } catch {}
        try { await tables.updateRow({databaseId,tableId:"listener_profiles",rowId:uid,data:{display_name:input.data.display_name||current.name,avatar_url:input.data.avatar_url||current.prefs?.avatar_url||null,updated_at:now()}}); } catch {}
      }
      const user=toUser(await account.get()); await notify("USER_UPDATED"); return {data:{user},error:null};
    } catch(error){ return {data:{user:null},error}; }
  },
  async resetPasswordForEmail(email,opts={}) {
    try { await account.createRecovery({email,url:opts.redirectTo||cfg.resetPasswordUrl}); return {data:{},error:null}; }
    catch(error){ return {data:{},error}; }
  }
};
const bucketFromUrl = value => {
  const match=String(value||"").match(/\/storage\/buckets\/([^/]+)\/files\/([^/?]+)/);
  return match ? {bucketId:match[1],fileId:match[2]} : null;
};
const bucketFor = (path,file) => {
  const direct=bucketFromUrl(path);
  if (direct) return direct.bucketId;
  const ext=String(path||"").split("?")[0].split(".").pop().toLowerCase();
  const isAudio=String(file?.type||"").startsWith("audio/") || /^(mp3|m4a|aac|wav|ogg|flac)$/.test(ext) || /^audio\//i.test(String(path||""));
  return isAudio ? cfg.audioBucketId : cfg.imagesBucketId;
};
const fileUrl = (bucketId,fileId) => cfg.appwriteEndpoint+"/storage/buckets/"+bucketId+"/files/"+fileId+"/view?project="+cfg.appwriteProjectId;
const fileDownloadUrl = (bucketId,fileId) => cfg.appwriteEndpoint+"/storage/buckets/"+bucketId+"/files/"+fileId+"/download?project="+cfg.appwriteProjectId;
const resolveFile = path => {
  const direct=bucketFromUrl(path);
  if(direct) return direct;
  const saved=fileMap[path];
  if(!saved) return null;
  if(typeof saved==="string") return {bucketId:bucketFor(path),fileId:saved};
  return {bucketId:saved.bucketId||bucketFor(path),fileId:saved.fileId||saved.id};
};
const storageApi = {
  from(bucket) {
    return {
      getPublicUrl(path) {
        if (/^https?:\/\//i.test(String(path||""))) return {data:{publicUrl:String(path)}};
        const entry=resolveFile(path);
        return {data:{publicUrl:entry?fileUrl(entry.bucketId,entry.fileId):""}};
      },
      async createSignedUrl(path,expiresIn=3600) {
        const entry=resolveFile(path);
        if(!entry) return {data:null,error:new Error("File reference not found.")};
        return {data:{signedUrl:fileUrl(entry.bucketId,entry.fileId),signedURL:fileUrl(entry.bucketId,entry.fileId)},error:null};
      },
      async upload(path,file,opts={}) {
        try {
          const bucketId=bucketFor(path,file), user=await account.get().catch(()=>null);
          const permissions=[Permission.read(Role.any()),Permission.update(Role.user(adminId)),Permission.delete(Role.user(adminId))];
          if(user?.$id) permissions.push(Permission.update(Role.user(user.$id)),Permission.delete(Role.user(user.$id)));
          const result=await storage.createFile({bucketId,fileId:ID.unique(),file,permissions});
          const url=fileUrl(bucketId,result.$id);
          fileMap[path]={id:result.$id,bucketId}; fileMap[url]={id:result.$id,bucketId};
          try { localStorage.setItem(fileMapKey,JSON.stringify(fileMap)); } catch {}
          return {data:{path:url,id:result.$id},error:null};
        } catch(error){ return {data:null,error}; }
      },
      async download(path) {
        try {
          const entry=resolveFile(path);
          if(!entry) throw new Error("File reference not found.");
          const response=await fetch(fileDownloadUrl(entry.bucketId,entry.fileId),{credentials:"include"});
          if(!response.ok) throw new Error("File download failed.");
          return {data:await response.blob(),error:null};
        } catch(error){ return {data:null,error}; }
      },
      async remove(paths) {
        try {
          for(const path of paths) {
            const entry=resolveFile(path);
            if(!entry) continue;
            await storage.deleteFile({bucketId:entry.bucketId,fileId:entry.fileId});
            delete fileMap[path];
          }
          try { localStorage.setItem(fileMapKey,JSON.stringify(fileMap)); } catch {}
          return {data:paths,error:null};
        } catch(error){ return {data:null,error}; }
      }
    };
  }
};
async function rpc(name,args={}) {
  try {
    if(name==="is_lousic_admin") {
      const user=await account.get();
      try { await tables.getRow({databaseId,tableId:"admin_users",rowId:user.$id}); return {data:true,error:null}; }
      catch { try { const p=await tables.getRow({databaseId,tableId:"profiles",rowId:user.$id}); return {data:p.is_admin===true,error:null}; } catch { return {data:false,error:null}; } }
    }
    if(name==="is_listener_username_available") {
      const username=String(args.p_username||"").toLowerCase();
      const result=await tables.listRows({databaseId,tableId:"listener_profiles",queries:[Query.equal("username",[username]),Query.limit(1)]});
      return {data:(result.rows||[]).length===0,error:null};
    }
    if(name==="get_song_charts") {
      const days=Math.max(1,Math.min(365,Number(args.p_days||7)));
      const cutoff=new Date(Date.now()-days*86400000).toISOString();
      const events=await fetchRows("song_stream_events",[{op:"gte",key:"streamed_at",value:cutoff}],[],5000,0);
      const counts=new Map();
      for(const event of events.rows){const key=String(event.song_id);counts.set(key,(counts.get(key)||0)+1);}
      const songs=await fetchRows("songs",[{op:"eq",key:"published",value:true}],[],5000,0);
      const ranked=songs.rows.map(song=>({song_id:song.id,title:song.title,artist:song.artist,period_streams:counts.get(String(song.id))||0}))
        .filter(song=>song.period_streams>0).sort((a,b)=>b.period_streams-a.period_streams).slice(0,50)
        .map((song,index)=>({...song,chart_position:index+1}));
      return {data:ranked,error:null};
    }
    if(name==="record_song_stream") {
      const user=await account.get().catch(()=>null);
      const data={song_id:String(args.p_song_id),user_id:user?.$id||null,session_id:args.p_session_id||null,played_at:now()};
      await tables.createRow({databaseId,tableId:"stream_events",rowId:ID.unique(),data});
      return {data:true,error:null};
    }
    const field=name==="increment_news_view"?"view_count":name==="increment_song_download"?"download_count":"stream_count";
    const table=name==="increment_news_view"?"news":"songs";
    if(!["increment_news_view","increment_song_download","increment_song_stream"].includes(name)) throw new Error("Unsupported Appwrite operation: "+name);
    const id=String(name==="increment_news_view"?args.p_news_id:args.p_song_id);
    const row=await tables.getRow({databaseId,tableId:table,rowId:id});
    await tables.updateRow({databaseId,tableId:table,rowId:id,data:{[field]:Number(row[field]||0)+1}});
    return {data:null,error:null};
  } catch(error){ return {data:null,error}; }
}
window.LOUSIC_APPWRITE={client,account,tables,storage,ID,Query};
window.supabase={createClient:()=>({from:table=>new QueryBuilder(table),auth,storage:storageApi,rpc})};
console.info("Lousic connected to Appwrite.");
