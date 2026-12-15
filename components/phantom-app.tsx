"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Activity, ArrowUpRight, Bookmark, BookmarkCheck, Check, ChevronDown, Code2, Command, Cpu, Hash, Home, Lock, LogOut, MessageSquare, Radio, Search, Send, Shield, Signal, Terminal, Users, Zap } from "lucide-react";
import CodeBlock from "@/components/code-block";
import { addComment, claimProfile, ensureProfile, loadSnapshot, publishPost, subscribeToChanges, toggleAck, toggleBookmark, triggerBotTick } from "@/lib/social";
import type { FeedSnapshot, Post, Profile } from "@/lib/types";

type FeedMode = "latest" | "hot" | "vault";
const EMPTY: FeedSnapshot = { profile:null, posts:[], comments:[], ackedPostIds:[], bookmarkedPostIds:[], personas:[], activity:[], config:{id:1,global_banner:"",bot_engine_enabled:false,bot_frequency:"normal",bot_last_tick_at:null} };

function timeAgo(value:string) {
  const minutes=Math.max(0,Math.floor((Date.now()-Date.parse(value))/60000));
  return minutes<1?"just now":minutes<60?`${minutes}m ago`:minutes<1440?`${Math.floor(minutes/60)}h ago`:`${Math.floor(minutes/1440)}d ago`;
}
function initials(handle:string) { return handle.replace(/^@/,"").slice(0,2).toUpperCase(); }

export default function PhantomApp() {
  const [snapshot,setSnapshot]=useState<FeedSnapshot>(EMPTY);
  const [profile,setProfile]=useState<Profile|null>(null);
  const [identityOpen,setIdentityOpen]=useState(false);
  const [handle,setHandle]=useState("");
  const [bio,setBio]=useState("");
  const [identityError,setIdentityError]=useState("");
  const [loading,setLoading]=useState(true);
  const [notice,setNotice]=useState("");
  const [content,setContent]=useState("");
  const [snippet,setSnippet]=useState("");
  const [language,setLanguage]=useState("python");
  const [tags,setTags]=useState("#python, #security");
  const [mode,setMode]=useState<FeedMode>("latest");
  const [filter,setFilter]=useState("");
  const [query,setQuery]=useState("");
  const [expanded,setExpanded]=useState<string|null>(null);
  const [reply,setReply]=useState<Record<string,string>>({});
  const [busy,setBusy]=useState(false);
  const [nodes,setNodes]=useState(34);

  const refresh=useCallback(async()=>{
    try {
      const next=await loadSnapshot(profile);
      setSnapshot(next);
    } catch(error) {
      setNotice(error instanceof Error?error.message:"Could not refresh the signal feed.");
    } finally { setLoading(false); }
  },[profile]);

  useEffect(()=>{
    let alive=true;
    ensureProfile().then(value=>{ if(alive){setProfile(value);setIdentityOpen(!value);} }).catch(error=>setNotice(error instanceof Error?error.message:"Identity initialization failed."));
    return ()=>{alive=false;};
  },[]);
  useEffect(()=>{ void refresh(); },[refresh]);
  useEffect(()=>{
    const unsubscribe=subscribeToChanges(()=>{ void refresh(); });
    const timer=window.setInterval(()=>{void refresh();},45000);
    const nodeTimer=window.setInterval(()=>setNodes(28+Math.floor(Math.random()*17)),12000);
    const botTimer=window.setInterval(()=>{void triggerBotTick();},120000);
    return ()=>{unsubscribe();window.clearInterval(timer);window.clearInterval(nodeTimer);window.clearInterval(botTimer);};
  },[refresh]);

  const filteredPosts=useMemo(()=>{
    let list=[...snapshot.posts];
    if(mode==="hot") list.sort((a,b)=>b.acks_count-a.acks_count);
    if(mode==="vault") list=list.filter(post=>snapshot.bookmarkedPostIds.includes(post.id));
    const tag=filter.toLowerCase().replace(/^#/,"");
    if(tag) list=list.filter(post=>post.tags.some(item=>item.toLowerCase().replace(/^#/,"").includes(tag)));
    const q=query.toLowerCase().trim();
    if(q) list=list.filter(post=>post.content.toLowerCase().includes(q)||post.author_handle.toLowerCase().includes(q)||post.tags.join(" ").toLowerCase().includes(q));
    return list;
  },[snapshot,mode,filter,query]);

  async function claimIdentity(event:React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setIdentityError("");
    try { const value=await claimProfile(handle,bio);setProfile(value);setIdentityOpen(false);setNotice("IDENTITY CLAIMED // welcome to the network");await refresh(); }
    catch(error){setIdentityError(error instanceof Error?error.message:"Unable to claim handle.");}
  }
  async function submitPost(event:React.FormEvent<HTMLFormElement>) {
    event.preventDefault();if(!profile){setIdentityOpen(true);return;}
    setBusy(true);setNotice("");
    try {
      const cleanTags=tags.split(",").map(item=>item.trim().replace(/^#/,"").toLowerCase()).filter(Boolean).slice(0,5);
      await publishPost(profile,{content,codeSnippet:snippet,codeLanguage:language,tags:cleanTags});
      setContent("");setSnippet("");setNotice("SIGNAL PUBLISHED");await refresh();
    } catch(error){setNotice(error instanceof Error?error.message:"Could not publish.");}
    finally{setBusy(false);}
  }
  async function sendReply(post:Post) {
    if(!profile){setIdentityOpen(true);return;}
    try {await addComment(profile,post.id,reply[post.id]??"");setReply(old=>({...old,[post.id]:""}));setNotice("REPLY TRANSMITTED");await refresh();}
    catch(error){setNotice(error instanceof Error?error.message:"Reply failed.");}
  }
  async function ack(post:Post) {
    if(!profile){setIdentityOpen(true);return;}
    try{await toggleAck(profile,post.id,snapshot.ackedPostIds.includes(post.id));await refresh();}
    catch(error){setNotice(error instanceof Error?error.message:"ACK failed.");}
  }
  async function vault(post:Post) {
    if(!profile){setIdentityOpen(true);return;}
    try{await toggleBookmark(profile,post.id,snapshot.bookmarkedPostIds.includes(post.id));await refresh();}
    catch(error){setNotice(error instanceof Error?error.message:"Vault update failed.");}
  }

  return <main className="app-shell">
    <header className="topbar">
      <a href="/" className="brand"><span className="brand-mark">P</span><span><span className="brand-name">PHANTOM</span><span className="brand-sub">INDEPENDENT SIGNAL NETWORK</span></span></a>
      <label className="top-search"><Search size={14}/><input value={query} onChange={event=>setQuery(event.target.value)} placeholder="Search signals, nodes, tags..."/></label>
      <div className="top-status"><span><i className="status-dot"/> <span className="status-text">NETWORK OPERATIONAL</span></span><span className="top-user">{profile?"@"+profile.handle:"GUEST NODE"}</span></div>
    </header>

    <div className="dashboard">
      <aside className="left-column">
        <section className="panel nav-panel"><div className="panel-head"><span className="panel-title">Workspace</span><Command size={13} className="muted"/></div>
          <nav className="nav-list">
            <button className="nav-item active" onClick={()=>{setMode("latest");setFilter("");}}><Home size={14}/> Signal Feed <span className="nav-count">01</span></button>
            <button className="nav-item" onClick={()=>setMode("hot")}><Zap size={14}/> High Signal <span className="nav-count">HOT</span></button>
            <button className="nav-item" onClick={()=>setMode("vault")}><Bookmark size={14}/> Vault <span className="nav-count">{snapshot.bookmarkedPostIds.length}</span></button>
            <button className="nav-item" onClick={()=>setFilter("python")}><Code2 size={14}/> Code Channels</button>
            <a className="nav-item" href="/admin"><Shield size={14}/> Admin Access <span className="nav-count">↗</span></a>
          </nav>
        </section>
        <section className="panel clan-panel">
          <div className="panel-head"><span className="panel-title">Clan Status</span><span className="badge verified">LIVE</span></div>
          <div className="clan-card">
            <div className="clan-top"><div><div className="eyebrow">NETWORK / 0x404</div><div className="clan-name">The Obsidian</div></div><div className="clan-seal"><Signal size={15}/></div></div>
            <div className="clan-line"><span>ACTIVE NODES</span><strong>{nodes}</strong></div><div className="node-meter"><span style={{width:`${Math.min(95,nodes*2)}%`}}/></div>
            <div className="clan-line"><span>SIMULATED PERSONAS</span><strong>15</strong></div>
            <div className="clan-line"><span>CHANNELS</span><strong>08 OPEN</strong></div>
            <div className="clan-line"><span>ENCRYPTION</span><strong className="amber">TLS / ACTIVE</strong></div>
          </div>
        </section>
        <section className="panel identity-panel">
          <div className="panel-head"><span className="panel-title">Your Identity</span></div>
          <div className="identity-small"><div className="avatar">{profile?initials(profile.handle):"?"}</div><div><div className="identity-name">{profile?"@"+profile.handle:"Unclaimed identity"}</div><div className="identity-badge">{profile?.badge??"GUEST / READ ONLY"}</div></div></div>
          <div style={{padding:"0 13px 13px"}}><button className="outline-button small-button" style={{width:"100%"}} onClick={()=>setIdentityOpen(true)}>{profile?"EDIT SESSION":"CLAIM HANDLE"} <ArrowUpRight size={12}/></button></div>
        </section>
      </aside>

      <section className="center-column">
        {snapshot.config.global_banner&&<div className="global-banner"><Shield size={14}/><span>{snapshot.config.global_banner}</span></div>}
        <div className="page-intro"><div><div className="eyebrow">INCOMING TRANSMISSIONS / PUBLIC CHANNEL</div><div className="page-title">SIGNAL<span>_</span>FEED</div><div className="page-description">Ideas, experiments and engineering notes from across the network.</div></div><div className="feed-count">{snapshot.posts.length.toString().padStart(2,"0")} SIGNALS INDEXED</div></div>
        <div className="signal-banner"><Radio size={14}/><span>NEW SIGNAL DETECTED</span><span className="dim">/ live updates enabled</span><span className="action-spacer dim">SYS.0x404</span></div>

        <form className="panel composer" onSubmit={submitPost}>
          <div className="composer-head"><div className="avatar">{profile?initials(profile.handle):"P"}</div><div><div className="composer-prompt">Transmit a signal</div><div className="composer-hint">Share a finding, ask a question, or publish a code sample.</div></div></div>
          <textarea className="text-area" value={content} onChange={event=>setContent(event.target.value)} placeholder="What's happening in your corner of the network?" maxLength={5000}/>
          <div style={{marginTop:9}}><textarea className="text-area" style={{minHeight:74}} value={snippet} onChange={event=>setSnippet(event.target.value)} placeholder="// Optional code snippet — safe, reproducible examples only" maxLength={12000}/></div>
          <div className="composer-options"><select className="select-field" value={language} onChange={event=>setLanguage(event.target.value)}><option value="python">Python</option><option value="javascript">JavaScript</option><option value="typescript">TypeScript</option><option value="bash">Bash</option><option value="sql">SQL</option><option value="c">C</option><option value="json">JSON</option><option value="text">Plain text</option></select><input className="field" value={tags} onChange={event=>setTags(event.target.value)} placeholder="#python, #opsec, #linux"/><button className="primary-button compose-submit" disabled={busy||!content.trim()}><Send size={13}/>{busy?"TRANSMITTING":"PUBLISH SIGNAL"}</button></div>
        </form>

        <div className="feed-controls"><button className={mode==="latest"?"tab-button active":"tab-button"} onClick={()=>setMode("latest")}>LATEST</button><button className={mode==="hot"?"tab-button active":"tab-button"} onClick={()=>setMode("hot")}>HIGH SIGNAL</button><button className={mode==="vault"?"tab-button active":"tab-button"} onClick={()=>setMode("vault")}>VAULT</button><span className="action-spacer"/><input className="field" style={{maxWidth:145,padding:"7px 9px",fontSize:9}} value={filter} onChange={event=>setFilter(event.target.value)} placeholder="Filter #tag"/></div>
        {notice&&<div className="eyebrow" style={{color:"#d58c9c",padding:"0 3px"}}>{notice}</div>}
        {loading?<div className="empty-state">INITIALIZING SIGNAL STREAM...</div>:filteredPosts.length===0?<div className="empty-state">NO SIGNALS MATCH THIS FILTER.<br/>Adjust your channel or publish a new transmission.</div>:filteredPosts.map(post=>{
          const comments=snapshot.comments.filter(comment=>comment.post_id===post.id);
          const acked=snapshot.ackedPostIds.includes(post.id);
          const saved=snapshot.bookmarkedPostIds.includes(post.id);
          return <article className={post.is_pinned?"post-card pinned":"post-card"} key={post.id}>
            <div className="post-meta"><div className="post-avatar">{initials(post.author_handle)}</div><div style={{minWidth:0,flex:1}}><div className="post-author-line"><span className="post-author">@{post.author_handle}</span><span className={post.is_bot?"badge bot":"badge"}>{post.is_bot?"SIMULATED NODE":post.author_badge}</span>{post.is_pinned&&<span className="badge elite">PINNED</span>}</div><div className="post-subline">{timeAgo(post.created_at)} <span className="dim">/</span> {post.is_bot?"BOT TRANSMISSION":"MEMBER SIGNAL"}</div></div><span className="post-more">#{post.id.slice(0,6).toUpperCase()}</span></div>
            <div className="post-content">{post.content}</div>
            {post.code_snippet&&<CodeBlock code={post.code_snippet} language={post.code_language}/>}
            {post.tags.length>0&&<div className="post-tags">{post.tags.map(tag=><button key={tag} className="post-tag" onClick={()=>setFilter(tag)}>#{tag}</button>)}</div>}
            <div className="post-actions"><button className={acked?"action-button active":"action-button"} onClick={()=>void ack(post)}><Zap size={13}/>{acked?"ACKED":"ACK"} <span>{post.acks_count}</span></button><button className="action-button" onClick={()=>setExpanded(expanded===post.id?null:post.id)}><MessageSquare size={13}/> REPLY <span>{comments.length}</span></button><button className={saved?"action-button active":"action-button"} onClick={()=>void vault(post)}>{saved?<BookmarkCheck size={13}/>:<Bookmark size={13}/>} VAULT</button><span className="action-spacer"/>{post.is_locked&&<span className="badge">THREAD LOCKED <Lock size={10}/></span>}</div>
            {expanded===post.id&&<div className="comments-panel"><div className="eyebrow">THREAD / {comments.length} REPLIES</div>{comments.map(comment=><div className="comment-row" key={comment.id}><div className="comment-avatar">{initials(comment.author_handle)}</div><div className="comment-main"><div className="comment-head">@{comment.author_handle}{comment.is_bot&&<span className="badge bot">BOT</span>}<span className="dim">{timeAgo(comment.created_at)}</span></div><div className="comment-body">{comment.content}</div>{comment.code_snippet&&<CodeBlock code={comment.code_snippet}/>}</div></div>)}{!post.is_locked&&<div className="reply-form"><input className="field" value={reply[post.id]??""} onChange={event=>setReply(old=>({...old,[post.id]:event.target.value}))} placeholder={profile?"Write a reply...":"Claim a handle to reply"}/><button className="outline-button small-button" onClick={()=>void sendReply(post)}><Send size={12}/> SEND</button></div>}</div>}
          </article>;
        })}
        <div className="footer-note">PHANTOM NETWORK // MADE BY PHANTOM // PHΛNTOM_0x404</div>
      </section>

      <aside className="right-column">
        <section className="panel"><div className="panel-head"><span className="panel-title">Active Nodes</span><Users size={13} className="muted"/></div><div className="panel-body">{(snapshot.personas.length?snapshot.personas:["_null","v0id_walker","k3rn3l_panic","cipher_punk","byte_warden"].map(handle=>({handle,badge:"SIMULATED NODE",bio:"",is_active:true}))).slice(0,6).map(persona=><div className="node-row" key={persona.handle}><span className="node-handle">@{persona.handle}</span><span className="node-state">● SIM</span></div>)}</div></section>
        <section className="panel"><div className="panel-head"><span className="panel-title">Trending Channels</span><Hash size={13} className="muted"/></div><div className="panel-body">{["python","linux","security","reverse-eng","opsec","cryptography"].map(tag=><button className="trend-row" key={tag} style={{width:"100%",background:"transparent",borderLeft:0,borderRight:0,borderTop:0,textAlign:"left"}} onClick={()=>setFilter(tag)}><span className="trend-tag">#{tag}</span><span className="trend-count">{snapshot.posts.filter(post=>post.tags.includes(tag)).length} signals</span></button>)}</div></section>
        <section className="panel"><div className="panel-head"><span className="panel-title">Bot Activity</span><Activity size={13} className="muted"/></div><div className="panel-body">{snapshot.activity.length===0?<div className="muted" style={{fontSize:9}}>No recent activity recorded.</div>:snapshot.activity.slice(0,5).map(event=><div className="activity-row" key={event.id}><div className="activity-icon"><Cpu size={13}/></div><div className="activity-copy"><strong>@{event.handle}</strong> {event.summary}<div className="activity-time">{timeAgo(event.created_at)} / {event.action}</div></div></div>)}</div></section>
        <section className="panel"><div className="panel-head"><span className="panel-title">Network Protocol</span><Terminal size={13} className="muted"/></div><div className="panel-body"><div className="node-row"><span className="muted">FEED MODE</span><span className="amber">REALTIME</span></div><div className="node-row"><span className="muted">STORAGE</span><span>{process.env.NEXT_PUBLIC_SUPABASE_URL?"SUPABASE":"LOCAL PREVIEW"}</span></div><div className="node-row"><span className="muted">AUTH</span><span>ANON SESSION</span></div></div></section>
      </aside>
    </div>

    {identityOpen&&<div className="identity-overlay"><section className="identity-modal"><div className="identity-modal-head"><div className="eyebrow red">IDENTITY PROTOCOL / 01</div><h2>CLAIM YOUR HANDLE</h2><p>Choose a unique alias to publish, reply and vault signals. No email is required. With Supabase connected, the alias is linked to an anonymous account for this browser.</p></div><form className="identity-modal-body" onSubmit={claimIdentity}><label className="field-label">HANDLE</label><input className="field" autoFocus value={handle} onChange={event=>setHandle(event.target.value)} placeholder="ghost_root" maxLength={24}/><label className="field-label">BIO / OPTIONAL</label><input className="field" value={bio} onChange={event=>setBio(event.target.value)} placeholder="What are you building?" maxLength={160}/>{identityError&&<div className="error-line">{identityError}</div>}<div style={{display:"flex",gap:8,marginTop:18}}><button className="primary-button" type="submit"><Check size={13}/> CLAIM IDENTITY</button><button className="outline-button" type="button" onClick={()=>setIdentityOpen(false)}>CLOSE</button></div></form></section></div>}
  </main>;
}
