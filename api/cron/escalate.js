// Scheduled escalation: unviewed complaints are escalated after 12 hours.
const U=process.env.SUPABASE_URL||"https://xovjlxrlskxkvzvencwb.supabase.co";
const K=process.env.SUPABASE_SERVICE_ROLE_KEY,R=process.env.RESEND_API_KEY,F=process.env.RESEND_FROM_EMAIL;
const SITE="https://urbanease-flax.vercel.app";
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const validEmail=v=>typeof v==="string"&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
module.exports=async function(req,res){
 res.setHeader("Cache-Control","no-store");
 if(req.method!=="GET")return res.status(405).json({error:"Method not allowed."});
 const secret=process.env.CRON_SECRET;
 if(!secret||req.headers.authorization!=="Bearer "+secret)return res.status(401).json({error:"Unauthorized."});
 if(!K||!R||!F)return res.status(503).json({error:"Escalation email service is not configured."});
 try{
  const headers={apikey:K,Authorization:"Bearer "+K,"Content-Type":"application/json"};
  const cutoff=new Date(Date.now()-12*60*60*1000).toISOString();
  const params=new URLSearchParams({select:"id,reference_code,title,category,priority,description,location,created_at,escalated_at",status:"eq.submitted",created_at:"lte."+cutoff,staff_viewed_at:"is.null",escalated_at:"is.null"});
  const pendingResponse=await fetch(U+"/rest/v1/complaints?"+params.toString(),{headers});
  const pending=await pendingResponse.json().catch(()=>[]);
  if(!pendingResponse.ok)throw new Error("Could not load pending complaints.");
  let escalatedNow=0;
  for(const c of pending){
   const claim=await fetch(U+"/rest/v1/complaints?id=eq."+encodeURIComponent(c.id)+"&status=eq.submitted&staff_viewed_at=is.null&escalated_at=is.null",{method:"PATCH",headers:{...headers,Prefer:"return=representation"},body:JSON.stringify({escalated_at:new Date().toISOString()})});
   const rows=await claim.json().catch(()=>[]);
   if(!claim.ok)throw new Error("Could not mark a complaint as escalated.");
   if(rows.length)escalatedNow++;
  }
  const adminsResponse=await fetch(U+"/rest/v1/staff_users?select=user_id&role=eq.admin",{headers});
  const admins=adminsResponse.ok?await adminsResponse.json():[];
  const usersResponse=await fetch(U+"/auth/v1/admin/users?page=1&per_page=1000",{headers});
  const usersPayload=usersResponse.ok?await usersResponse.json():{};
  const users=Array.isArray(usersPayload)?usersPayload:(usersPayload.users||[]);
  const recipients=[...new Set(admins.map(a=>users.find(u=>u.id===a.user_id)?.email).filter(validEmail).map(x=>x.toLowerCase()))];
  if(!recipients.length)return res.status(200).json({ok:true,escalated:escalatedNow,emails_sent:0,warning:"No Supreme Officer/Admin email accounts are configured."});
  const retryParams=new URLSearchParams({select:"id,reference_code,title,category,priority,description,location,created_at,escalated_at",status:"eq.submitted",staff_viewed_at:"is.null",escalated_at:"not.is.null",escalation_email_sent_at:"is.null"});
  const retryResponse=await fetch(U+"/rest/v1/complaints?"+retryParams.toString(),{headers});
  const due=await retryResponse.json().catch(()=>[]);
  if(!retryResponse.ok)throw new Error("Could not load escalation notifications.");
  const from=F.includes("<")?F:"GOVINTEL <"+F+">";
  let sent=0,failed=0;
  for(const c of due){
   const age=Math.max(0,Math.floor((Date.now()-new Date(c.created_at).getTime())/3600000));
   const html='<div style="font-family:Arial,sans-serif;background:#f2f6f8;padding:24px;color:#203044"><div style="max-width:680px;margin:auto;background:#fff;border:1px solid #dce5e9;border-radius:10px;overflow:hidden"><header style="background:#7b2d22;color:#fff;padding:22px"><b>GOVINTEL · SUPREME OFFICER ESCALATION</b><h2 style="margin:10px 0 0">Officer review overdue</h2></header><main style="padding:24px"><p>A complaint has remained unviewed by a Normal Officer for at least 12 hours. Supreme Officer action is required.</p><table style="width:100%;border-collapse:collapse">'+[["Reference",c.reference_code],["Department",c.category],["Priority",c.priority],["Title",c.title],["Description",c.description],["Location",c.location],["Submitted",new Date(c.created_at).toLocaleString("en-IN")],["Age",age+" hours"]].map(([k,v])=>'<tr><td style="padding:9px;border-bottom:1px solid #e7edf0;color:#607080;width:130px;vertical-align:top">'+esc(k)+'</td><td style="padding:9px;border-bottom:1px solid #e7edf0;white-space:pre-wrap">'+esc(v)+'</td></tr>').join("")+'</table><p style="margin-top:24px"><a href="'+SITE+'/admin.html?complaint='+encodeURIComponent(c.id)+'" style="display:inline-block;background:#7b2d22;color:white;padding:12px 20px;border-radius:6px;text-decoration:none;font-weight:bold">Open escalated complaint</a></p><small>Automated GOVINTEL workflow notification. This is not an official government communication.</small></main></div></div>';
   const results=await Promise.allSettled(recipients.map(to=>fetch("https://api.resend.com/emails",{method:"POST",headers:{Authorization:"Bearer "+R,"Content-Type":"application/json"},body:JSON.stringify({from,to:[to],subject:"GOVINTEL · SUPREME OFFICER ESCALATION · "+c.reference_code,html})}).then(r=>{if(!r.ok)throw new Error("Resend "+r.status);return r.json();})));
   const errors=results.filter(x=>x.status==="rejected").length;
   if(errors){failed+=errors;continue;}
   const mark=await fetch(U+"/rest/v1/complaints?id=eq."+encodeURIComponent(c.id),{method:"PATCH",headers:{...headers,Prefer:"return=minimal"},body:JSON.stringify({escalation_email_sent_at:new Date().toISOString()})});
   if(!mark.ok)failed++;else sent+=recipients.length;
  }
  return res.status(failed?207:200).json({ok:failed===0,checked:pending.length,escalated:escalatedNow,notifications_pending:due.length,emails_sent:sent,email_failures:failed});
 }catch(e){return res.status(500).json({error:"Escalation job failed: "+String(e.message||"Unexpected error").slice(0,160)});}
};
