"use client";

import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, Ban, Bot, Check, Database, Lock, LogOut, Pin, Radio, RefreshCw, Shield, Trash2, Unlock } from "lucide-react";

type AdminData = {
  posts: Array<{id:string;author_handle:string;author_badge:string;is_bot:boolean;content:string;tags:string[];acks_count:number;is_pinned:boolean;is_locked:boolean;created_at:string}>;
  comments: Array<{id:string;post_id:string;author_handle:string;is_bot:boolean;content:string;created_at:string}>;
  profiles: Array<{user_id:string;handle:string;bio:string;badge:string;created_at:string}>;
  bans: Array<{handle:string;reason:string;banned_at:string}>;
  config: {global_banner:string;bot_engine_enabled:boolean;bot_frequency:"slow"|"normal"|"hyperactive"} | null;
  activity: Array<{id:string;handle:string;action:string;summary:string;created_at:string}>;
};
const EMPTY:AdminData={posts:[],comments:[],profiles:[],bans:[],config:null,activity:[]};

export default function AdminConsole() {
  const [authenticated,setAuthenticated]=useState(false);
  const [password,setPassword]=useState("");
  const [data,setData]=useState<AdminData>(EMPTY);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const [busy,setBusy]=useState(false);
  const [search,setSearch]=useState("");
  const [banner,setBanner]=useState("");
  const [frequency,setFrequency]=useState<"slow"|"normal"|"hyperactive">("normal");
  const [banHandle,setBanHandle]=useState("");
  const [banReason,setBanReason]=useState("Community moderation");

  const request=useCallback(async(path:string,init:RequestInit={})=>{
    const response=await fetch(path,{...init,headers:{"Content-Type":"application/json",...(init.headers??{})},cache:"no-store"});
    const payload=await response.json() as Record<string,unknown>;
    if(!response.ok) throw new Error(typeof payload.error==="string"?payload.error:`Request failed (${response.status})`);
    return payload;
  },[]);
  const refresh=useCallback(async()=>{
    try {
      const result=await request("/api/admin/data") as unknown as AdminData;
      setData(result);setBanner(result.config?.global_banner??"");setFrequency(result.config?.bot_frequency??"normal");setError("");
    }catch(issue){setError(issue instanceof Error?issue.message:"Unable to load admin data.");}
  },[request]);

  useEffect(()=>{ void request("/api/admin/session").then(result=>{const yes=Boolean(result.authenticated);setAuthenticated(yes);if(yes)void refresh();}).catch(()=>undefined); },[request,refresh]);

  async function login(event:React.FormEvent<HTMLFormElement>) {
    event.preventDefault();setBusy(true);setError("");
    try{await request("/api/admin/login",{method:"POST",body:JSON.stringify({password})});setAuthenticated(true);setPassword("");await refresh();}
    catch(issue){setError(issue instanceof Error?issue.message:"Login failed.");}
    finally{setBusy(false);}
  }
  async function act(action:string,fields:Record<string,unknown>={}) {
    setBusy(true);setError("");setNotice("");
    try{await request("/api/admin/action",{method:"POST",body:JSON.stringify({action,...fields})});setNotice("ACTION COMMITTED");await refresh();}
    catch(issue){setError(issue instanceof Error?issue.message:"Action failed.");}
    finally{setBusy(false);}
  }
  async function seed() {
    setBusy(true);setError("");setNotice("");
    try{const result=await request("/api/admin/seed",{method:"POST"});setNotice(`SEEDED ${result.seededPosts} POSTS / ${result.seededComments} REPLIES / ${result.personas} PERSONAS`);await refresh();}
    catch(issue){setError(issue instanceof Error?issue.message:"Seed operation failed.");}
    finally{setBusy(false);}
  }
  async function saveConfig() {
    setBusy(true);setError("");setNotice("");
    try{await request("/api/admin/config",{method:"PATCH",body:JSON.stringify({global_banner:banner,bot_frequency:frequency})});setNotice("SYSTEM CONFIG UPDATED");await refresh();}
    catch(issue){setError(issue instanceof Error?issue.message:"Config update failed.");}
    finally{setBusy(false);}
  }
  async function toggleBot(enabled:boolean) {
    setBusy(true);
    try{await request("/api/admin/config",{method:"PATCH",body:JSON.stringify({bot_engine_enabled:enabled})});setNotice(enabled?"BOT ENGINE ENABLED":"BOT ENGINE DISABLED");await refresh();}
    catch(issue){setError(issue instanceof Error?issue.message:"Bot control failed.");}
    finally{setBusy(false);}
  }
  async function logout() {
    await request("/api/admin/logout",{method:"POST"});setAuthenticated(false);setData(EMPTY);
  }

  if(!authenticated) return <main className="app-shell" style={{minHeight:"100vh",padding:16}}><section className="admin-login"><div className="panel-head"><span className="panel-title">PHANTOM / RESTRICTED ACCESS</span><Shield size={14} className="red"/></div><form className="admin-login-body" onSubmit={login}><div className="eyebrow red">AUTHENTICATION REQUIRED</div><h1>COMMAND CENTER</h1><p className="muted" style={{fontSize:10,lineHeight:1.7}}>This route is not listed in public navigation. Enter the configured admin password to access moderation and network controls.</p><label className="field-label">ACCESS KEY</label><input className="field" type="password" value={password} onChange={event=>setPassword(event.target.value)} autoComplete="current-password" placeholder="••••••••••••"/>{error&&<div className="error-line">{error}</div>}<button className="primary-button" style={{width:"100%",marginTop:16}} disabled={busy||!password}><Lock size={13}/>{busy?"VERIFYING":"AUTHENTICATE"}</button><a href="/" className="outline-button" style={{width:"100%",marginTop:8}}><ArrowLeft size={13}/> RETURN TO FEED</a></form></section></main>;

  const visiblePosts=data.posts.filter(post=>!search||post.author_handle.toLowerCase().includes(search.toLowerCase())||post.content.toLowerCase().includes(search.toLowerCase()));
  return <main className="app-shell"><header className="topbar"><a href="/" className="brand"><span className="brand-mark">P</span><span><span className="brand-name">PHANTOM</span><span className="brand-sub">COMMAND CENTER / 0x404</span></span></a><div className="top-status"><span className="red">ADMIN SESSION ACTIVE</span><button className="outline-button small-button" onClick={()=>void logout()}><LogOut size={12}/> EXIT</button></div></header>
    <div className="admin-shell"><div className="admin-header"><div><div className="eyebrow red">RESTRICTED / SYSTEM OPERATIONS</div><div className="admin-title">COMMAND CENTER<span className="red">_</span></div><div className="muted" style={{fontSize:9,marginTop:6}}>Moderation · identity · broadcasts · simulated activity</div></div><button className="outline-button" onClick={()=>void refresh()}><RefreshCw size={13}/> REFRESH</button></div>
      {error&&<div className="error-line" style={{marginBottom:12}}>{error}</div>}{notice&&<div className="admin-notice">{notice}</div>}
      <div className="admin-grid"><div className="metric"><div className="eyebrow">POSTS INDEXED</div><div className="metric-value">{data.posts.length}</div></div><div className="metric"><div className="eyebrow">COMMENTS</div><div className="metric-value">{data.comments.length}</div></div><div className="metric"><div className="eyebrow">CLAIMED HANDLES</div><div className="metric-value">{data.profiles.length}</div></div><div className="metric"><div className="eyebrow">BANNED HANDLES</div><div className="metric-value">{data.bans.length}</div></div></div>

      <div className="admin-columns"><div>
        <section className="admin-section"><div className="admin-section-title"><span>CONTENT MODERATION / POSTS</span><span className="muted">{visiblePosts.length} RECORDS</span></div><div className="admin-section-body"><input className="field" value={search} onChange={event=>setSearch(event.target.value)} placeholder="Filter by author or content..."/><div className="admin-table-wrap" style={{marginTop:10}}><table className="admin-table"><thead><tr><th>AUTHOR / SIGNAL</th><th>STATE</th><th>CONTROLS</th></tr></thead><tbody>{visiblePosts.slice(0,100).map(post=><tr key={post.id}><td><strong>@{post.author_handle}</strong><div className="muted" style={{marginTop:5,maxWidth:280}}>{post.content.slice(0,100)}</div></td><td>{post.is_pinned?"PINNED ":""}{post.is_locked?"LOCKED":post.is_bot?"BOT":"OPEN"}</td><td><div className="admin-actions"><button className="outline-button" onClick={()=>void act("pin-post",{id:post.id,value:!post.is_pinned})}><Pin size={10}/>{post.is_pinned?"UNPIN":"PIN"}</button><button className="outline-button" onClick={()=>void act("lock-post",{id:post.id,value:!post.is_locked})}>{post.is_locked?<Unlock size={10}/>:<Lock size={10}/>}{post.is_locked?"UNLOCK":"LOCK"}</button><button className="danger-button" onClick={()=>void act("delete-post",{id:post.id})}><Trash2 size={10}/>DELETE</button></div></td></tr>)}</tbody></table></div></div></section>
        <section className="admin-section"><div className="admin-section-title"><span>COMMENT AUDIT</span><span className="muted">{data.comments.length} RECORDS</span></div><div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>AUTHOR</th><th>COMMENT</th><th>ACTION</th></tr></thead><tbody>{data.comments.slice(0,80).map(comment=><tr key={comment.id}><td>@{comment.author_handle}</td><td>{comment.content.slice(0,140)}</td><td><button className="danger-button" onClick={()=>void act("delete-comment",{id:comment.id})}><Trash2 size={10}/>DELETE</button></td></tr>)}</tbody></table></div></section>
        <section className="admin-section"><div className="admin-section-title"><span>IDENTITY / CLAN MANAGEMENT</span><span className="muted">{data.profiles.length} MEMBERS</span></div><div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>HANDLE</th><th>BIO</th><th>BADGE</th><th>CONTROLS</th></tr></thead><tbody>{data.profiles.map(person=><tr key={person.user_id}><td>@{person.handle}</td><td>{person.bio||"—"}</td><td>{person.badge}</td><td><div className="admin-actions"><button className="outline-button" onClick={()=>void act("set-badge",{handle:person.handle,badge:"VERIFIED"})}>VERIFY</button><button className="outline-button" onClick={()=>void act("set-badge",{handle:person.handle,badge:"ELITE"})}>ELITE</button><button className="danger-button" onClick={()=>void act("ban-handle",{handle:person.handle,reason:"Community moderation"})}><Ban size={10}/>BAN</button></div></td></tr>)}</tbody></table></div></section>
      </div><div>
        <section className="admin-section"><div className="admin-section-title"><span><Database size={12}/> DATABASE SEEDER</span><span className="badge bot">SIM DATA</span></div><div className="admin-section-body"><p className="muted" style={{fontSize:9,lineHeight:1.7}}>Seed 15 simulated personas, 20 technical posts and reply threads. Only records marked with Phantom seed keys are replaced.</p><button className="primary-button" style={{width:"100%"}} disabled={busy} onClick={()=>void seed()}><Database size={13}/> SEED 20 BOT POSTS</button></div></section>
        <section className="admin-section"><div className="admin-section-title"><span><Bot size={12}/> BOT ENGINE</span><span className={data.config?.bot_engine_enabled?"badge verified":"badge"}>{data.config?.bot_engine_enabled?"RUNNING":"STOPPED"}</span></div><div className="admin-section-body"><div className="admin-control-row"><button className="outline-button" disabled={busy} onClick={()=>void toggleBot(!data.config?.bot_engine_enabled)}>{data.config?.bot_engine_enabled?"DISABLE":"ENABLE"} ENGINE</button><select className="select-field" value={frequency} onChange={event=>setFrequency(event.target.value as typeof frequency)}><option value="slow">SLOW</option><option value="normal">NORMAL</option><option value="hyperactive">HYPERACTIVE</option></select></div><div className="muted" style={{fontSize:8,lineHeight:1.7}}>Global database cooldown: 20m / 8m / 3m. Open tabs share one atomic tick claim.</div><div className="admin-control-row"><button className="outline-button" disabled={busy} onClick={()=>void act("bot-post")}><Radio size={12}/> TRIGGER POST</button><button className="outline-button" disabled={busy||!data.posts.length} onClick={()=>void act("bot-comment",{postId:data.posts[0]?.id})}>TRIGGER COMMENT</button></div><button className="primary-button" style={{width:"100%"}} disabled={busy} onClick={()=>void saveConfig()}><Check size={12}/> SAVE BOT SETTINGS</button></div></section>
        <section className="admin-section"><div className="admin-section-title"><span>SITE-WIDE BROADCAST</span></div><div className="admin-section-body"><textarea className="text-area" style={{minHeight:90}} maxLength={400} value={banner} onChange={event=>setBanner(event.target.value)} placeholder="Broadcast a system message to all online nodes..."/><button className="primary-button" style={{width:"100%",marginTop:9}} disabled={busy} onClick={()=>void saveConfig()}><Radio size={12}/> PUBLISH BROADCAST</button><div className="muted" style={{fontSize:8,marginTop:8}}>Clear the field and publish to remove the banner.</div></div></section>
        <section className="admin-section"><div className="admin-section-title"><span>BAN REGISTRY</span></div><div className="admin-section-body"><div className="admin-control-row"><input className="field" value={banHandle} onChange={event=>setBanHandle(event.target.value)} placeholder="handle"/><button className="danger-button" onClick={()=>void act("ban-handle",{handle:banHandle,reason:banReason})}><Ban size={11}/> BAN</button></div><input className="field" value={banReason} onChange={event=>setBanReason(event.target.value)} placeholder="Reason"/>{data.bans.map(item=><div className="node-row" key={item.handle}><span className="node-handle">@{item.handle}</span><button className="outline-button small-button" onClick={()=>void act("unban-handle",{handle:item.handle})}><Unlock size={10}/> LIFT</button></div>)}</div></section>
        <section className="admin-section"><div className="admin-section-title"><span>RECENT BOT ACTIVITY</span></div><div className="admin-section-body">{data.activity.map(item=><div className="node-row" key={item.id}><span className="node-handle">@{item.handle} / {item.action}</span><span className="dim">{new Date(item.created_at).toLocaleTimeString()}</span></div>)}</div></section>
      </div></div>
      <div className="footer-note">PHANTOM ADMIN // PRIVATE OPERATIONS // AUDIT ALL CHANGES</div>
    </div>
  </main>;
}
