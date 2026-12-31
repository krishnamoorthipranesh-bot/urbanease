// Secure complaint resolution and notification endpoint.
const SUPABASE_URL=process.env.SUPABASE_URL||"https://xovjlxrlskxkvzvencwb.supabase.co";
const SUPABASE_ANON_KEY=process.env.SUPABASE_ANON_KEY||"sb_publishable_m8dh9Jh3K5FqDhMsJpEBew_ScOO7gI0";
const SERVICE_KEY=process.env.SUPABASE_SERVICE_ROLE_KEY;
const RESEND_KEY=process.env.RESEND_API_KEY;
const RAW_FROM=process.env.RESEND_FROM_EMAIL||"onboarding@resend.dev";
const FROM=RAW_FROM?(RAW_FROM.includes("<")?RAW_FROM.replace(/^[^<]*</,"GOVINTEL <"):"GOVINTEL <"+RAW_FROM+">"):RAW_FROM;
const SITE="https://urbanease-krishnamoorthipranesh-2865.vercel.app";
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
async function sendEmail(to,subject,html){
 const r=await fetch("https://api.resend.com/emails",{method:"POST",headers:{Authorization:"Bearer "+RESEND_KEY,"Content-Type":"application/json"},body:JSON.stringify({from:FROM,to:[to],subject,html})});
 const body=await r.json().catch(()=>({}));
 if(!r.ok){console.error("Resend resolution email rejected",r.status,JSON.stringify(body).slice(0,1000));throw new Error("Resend "+r.status+": "+String(body.message||body.name||"delivery rejected").slice(0,180));}
 return body;
}
async function signedPhoto(path){
 const r=await fetch(SUPABASE_URL+"/storage/v1/object/sign/complaint-images/"+path.split("/").map(encodeURIComponent).join("/"),{method:"POST",headers:{apikey:SERVICE_KEY,Authorization:"Bearer "+SERVICE_KEY,"Content-Type":"application/json"},body:JSON.stringify({expiresIn:604800})});
 if(!r.ok)return null;
 const j=await r.json();
 return j.signedURL?.startsWith("http")?j.signedURL:SUPABASE_URL+"/storage/v1"+j.signedURL;
}
function makeEmail(c,links,role){
 const rows=[["Reference",c.reference_code],["Issue",c.title],["Category",c.category],["Location",c.location],["Resolved on",new Date(c.resolved_at).toLocaleString("en-IN")]];
 const photos=links.length?'<h3 style="font-size:16px">Resolution evidence</h3>'+links.map((u,i)=>'<p><a href="'+esc(u)+'">View proof photo '+(i+1)+'</a></p>').join(""):"";
 return '<div style="margin:0;background:#f1f4f7;padding:26px 12px;font-family:Arial,sans-serif;color:#1d2b3a"><div style="max-width:660px;margin:auto;background:#fff;border:1px solid #dce3ea;border-radius:8px;overflow:hidden"><header style="background:#173b61;color:#fff;padding:24px 28px"><div style="font-size:12px;letter-spacing:2px;font-weight:bold">GOVINTEL · CIVIC SERVICE UPDATE</div><h1 style="font-size:23px;margin:12px 0 4px">Complaint resolved</h1><div style="font-size:13px;color:#dce8f4">Service status notification</div></header><main style="padding:26px 28px;line-height:1.6"><p>Dear '+(role==="Admin"?"Administrator":"Resident")+',</p><p>The complaint below has been marked <b style="color:#13764b">RESOLVED</b> by an authorised GOVINTEL administrator.</p><table style="width:100%;border-collapse:collapse;font-size:14px">'+rows.map(x=>'<tr><td style="padding:9px;border-bottom:1px solid #e6ebf0;color:#5d6c7b;width:125px">'+esc(x[0])+'</td><td style="padding:9px;border-bottom:1px solid #e6ebf0;font-weight:600">'+esc(x[1])+'</td></tr>').join("")+'</table><h3 style="font-size:16px">Resolution details</h3><p style="white-space:pre-wrap">'+esc(c.resolution_note)+'</p>'+photos+'<p><a href="'+SITE+'/track.html" style="display:inline-block;background:#173b61;color:#fff;text-decoration:none;padding:12px 18px;border-radius:5px">View complaint status</a></p><p>Thank you for helping improve the community.</p><p style="font-size:12px;color:#6e7d8c;border-top:1px solid #e6ebf0;padding-top:16px">This notification was sent by GOVINTEL and is not an official government communication.</p></main></div></div>';
}
module.exports=async function(req,res){
 res.setHeader("Cache-Control","no-store");
 if(req.method!=="POST")return res.status(405).json({error:"Method not allowed."});
 if(!SERVICE_KEY)return res.status(503).json({error:"Database service is not configured."});
 const token=(req.headers.authorization||"").startsWith("Bearer ")?req.headers.authorization.slice(7):"";
 if(!token)return res.status(401).json({error:"Sign in as an authorised Admin."});
 try{
  const auth=await fetch(SUPABASE_URL+"/auth/v1/user",{headers:{apikey:SUPABASE_ANON_KEY,Authorization:"Bearer "+token}});
  if(!auth.ok)return res.status(401).json({error:"Session expired. Sign in again."});
  const caller=await auth.json();
  const headers={apikey:SERVICE_KEY,Authorization:"Bearer "+SERVICE_KEY,"Content-Type":"application/json"};
  const membership=await fetch(SUPABASE_URL+"/rest/v1/staff_users?select=user_id,role&user_id=eq."+encodeURIComponent(caller.id),{headers});
  const members=await membership.json();
  if(!membership.ok||!members.some(x=>["admin","staff"].includes(x.role)))return res.status(403).json({error:"Authorised Officer access required."});
  const {complaintId,staffNote,resolutionNote,resolutionImageUrls}=req.body||{};
  if(!/^[0-9a-f-]{36}$/i.test(String(complaintId||""))||typeof resolutionNote!=="string"||resolutionNote.trim().length<5||resolutionNote.length>1500||!Array.isArray(resolutionImageUrls)||resolutionImageUrls.length<1||resolutionImageUrls.length>3||resolutionImageUrls.some(p=>typeof p!=="string"||!/^[a-f0-9-]{20,80}\.(jpg|jpeg|png|webp)$/i.test(p)))return res.status(400).json({error:"Enter resolution details and upload 1–3 valid proof photos."});
  const lookup=await fetch(SUPABASE_URL+"/rest/v1/complaints?select=id,reference_code,title,category,location,created_at,reporter_email,status&id=eq."+encodeURIComponent(complaintId),{headers});
  const found=await lookup.json();
  if(!lookup.ok||!found.length)return res.status(404).json({error:"Complaint not found."});
  const old=found[0];
  if(old.status==="resolved")return res.status(409).json({error:"This complaint is already resolved."});
  const update=await fetch(SUPABASE_URL+"/rest/v1/complaints?id=eq."+encodeURIComponent(complaintId),{method:"PATCH",headers:{...headers,Prefer:"return=representation"},body:JSON.stringify({status:"resolved",staff_note:staffNote||null,resolution_note:resolutionNote.trim(),resolution_image_urls:resolutionImageUrls,resolved_at:new Date().toISOString()})});
  const updated=await update.json();
  if(!update.ok||!updated.length)return res.status(502).json({error:"Could not save the resolution."});
  const c=updated[0];
  let sent=0,failed=0,warning=null;
  if(!RESEND_KEY||!FROM){
    warning="Complaint resolved and saved. Email notification settings need attention.";
  }else{
    try{
      const adminRowsResponse=await fetch(SUPABASE_URL+"/rest/v1/staff_users?select=user_id&role=eq.admin",{headers});
      const adminRows=adminRowsResponse.ok?await adminRowsResponse.json():[];
      const authUsersResponse=await fetch(SUPABASE_URL+"/auth/v1/admin/users?page=1&per_page=1000",{headers});
      const authPayload=authUsersResponse.ok?await authUsersResponse.json():{};
      const authUsers=Array.isArray(authPayload)?authPayload:(authPayload.users||[]);
      const adminEmails=adminRows.map(x=>authUsers.find(u=>u.id===x.user_id)?.email).filter(Boolean);
      const links=(await Promise.all(resolutionImageUrls.map(signedPhoto))).filter(Boolean);
      const recipients=[...new Set([old.reporter_email,...adminEmails,"krishnamoorthipranesh@gmail.com"].filter(Boolean).map(x=>String(x).toLowerCase()))];
      const outcomes=await Promise.allSettled(recipients.map(to=>sendEmail(to,"GOVINTEL complaint resolved · "+c.reference_code,makeEmail(c,links,to===String(old.reporter_email||"").toLowerCase()?"Resident":"Admin"))));
      sent=outcomes.filter(x=>x.status==="fulfilled").length;
      failed=outcomes.length-sent;
      if(failed)warning="Complaint resolved and saved, but one or more notification emails failed.";
    }catch(emailError){warning="Complaint resolved and saved, but email notification processing failed.";}
  }
  return res.status(200).json({ok:true,status:c.status,sent,failed,warning});
 }catch(error){return res.status(500).json({error:"Resolution failed: "+String(error.message||"Unexpected error").slice(0,180)});}
};