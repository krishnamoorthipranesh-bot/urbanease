// Authenticated status updates and formal email notifications for GOVINTEL.
const U=process.env.SUPABASE_URL||"https://xovjlxrlskxkvzvencwb.supabase.co";
const A=process.env.SUPABASE_ANON_KEY||"sb_publishable_m8dh9Jh3K5FqDhMsJpEBew_ScOO7gI0";
const K=process.env.SUPABASE_SERVICE_ROLE_KEY,R=process.env.RESEND_API_KEY,F=process.env.RESEND_FROM_EMAIL||"onboarding@resend.dev";
const FROM=F?(F.includes("<")?F.replace(/^[^<]*</,"GOVINTEL <"):"GOVINTEL <"+F+">"):F;
const SITE="https://urbanease-krishnamoorthipranesh-2865.vercel.app";
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
async function mail(to,subject,html){const r=await fetch("https://api.resend.com/emails",{method:"POST",headers:{Authorization:"Bearer "+R,"Content-Type":"application/json"},body:JSON.stringify({from:FROM,to:[to],subject,html})});const body=await r.json().catch(()=>({}));if(!r.ok){console.error("Resend status email rejected",r.status,JSON.stringify(body).slice(0,1000));throw new Error("Resend "+r.status+": "+String(body.message||body.name||"delivery rejected").slice(0,180));}return body;}
function html(c,role){
 const rejected=c.status==="rejected",heading=rejected?"Complaint not accepted":"Complaint is now in progress",explanation=rejected?c.staff_note:(c.staff_note||"The complaint has been accepted for review and is being processed by the GOVINTEL team.");
 const rows=[["Reference",c.reference_code],["Issue",c.title],["Category",c.category],["Location",c.location],["Updated on",new Date(c.updated_at).toLocaleString("en-IN")]];
 return '<div style="margin:0;background:#eef2f6;padding:26px 12px;font-family:Arial,sans-serif;color:#203044"><div style="max-width:660px;margin:auto;background:#fff;border:1px solid #d9e1e8;border-radius:8px;overflow:hidden"><header style="background:#173b61;color:#fff;padding:24px 28px"><div style="font-size:12px;letter-spacing:2px;font-weight:bold">GOVINTEL · CIVIC SERVICE UPDATE</div><h1 style="font-size:23px;margin:12px 0 4px">'+heading+'</h1><div style="font-size:13px;color:#dce8f4">Complaint status notification</div></header><main style="padding:26px 28px;line-height:1.65"><p>Dear '+(role==="Admin"?"Administrator":"Resident")+',</p><p>Your complaint status has been updated to <b style="color:'+(rejected?"#9b2c2c":"#175a45")+'">'+(rejected?"REJECTED":"IN PROGRESS")+'</b>.</p><table style="width:100%;border-collapse:collapse;font-size:14px">'+rows.map(x=>'<tr><td style="padding:9px;border-bottom:1px solid #e6ebf0;color:#5d6c7b;width:125px">'+esc(x[0])+'</td><td style="padding:9px;border-bottom:1px solid #e6ebf0;font-weight:600">'+esc(x[1])+'</td></tr>').join("")+'</table><h3 style="font-size:16px">'+(rejected?"Reason for rejection":"Staff update")+'</h3><p style="white-space:pre-wrap">'+esc(explanation||"No additional note was provided.")+'</p><p><a href="'+SITE+'/track.html" style="display:inline-block;background:#173b61;color:#fff;text-decoration:none;padding:12px 18px;border-radius:5px">View complaint status</a></p><p style="font-size:12px;color:#6e7d8c;border-top:1px solid #e6ebf0;padding-top:16px">This notification was sent by GOVINTEL and is not an official government communication.</p></main></div></div>';
}
module.exports=async function(req,res){
 res.setHeader("Cache-Control","no-store");
 if(req.method!=="POST")return res.status(405).json({error:"Method not allowed."});
 
 const token=(req.headers.authorization||"").startsWith("Bearer ")?req.headers.authorization.slice(7):"";
 if(!token)return res.status(401).json({error:"Sign in as an authorised Admin."});
 try{
  const auth=await fetch(U+"/auth/v1/user",{headers:{apikey:A,Authorization:"Bearer "+token}});
  if(!auth.ok)return res.status(401).json({error:"Session expired. Sign in again."});
  const caller=await auth.json(),headers={apikey:K,Authorization:"Bearer "+K,"Content-Type":"application/json"};
  const membership=await fetch(U+"/rest/v1/staff_users?select=role&user_id=eq."+encodeURIComponent(caller.id),{headers}),members=await membership.json();
  if(!membership.ok||!members.some(m=>["admin","staff"].includes(m.role)))return res.status(403).json({error:"Authorised Officer access required."});
  const {complaintId,status,staffNote}=req.body||{};
  const validComplaintId = /^[0-9a-f-]{36}$/i.test(String(complaintId || ""));
  const validStatus = ["submitted", "in_progress", "rejected"].includes(status);
  const noteIsString = typeof staffNote === "string";
  const noteTooLong = noteIsString && staffNote.trim().length > (status === "rejected" ? 1500 : 1000);
  const rejectionReasonMissing = status === "rejected" && (!noteIsString || staffNote.trim().length < 5);
  if (!validComplaintId || !validStatus || (staffNote != null && !noteIsString) || noteTooLong || rejectionReasonMissing) {
    return res.status(400).json({ error: "A valid status and required rejection reason are needed." });
  }
  const lookup=await fetch(U+"/rest/v1/complaints?select=id,reference_code,title,category,location,reporter_email,status&id=eq."+encodeURIComponent(complaintId),{headers}),found=await lookup.json();
  if(!lookup.ok||!found.length)return res.status(404).json({error:"Complaint not found."});
  const old=found[0];
  if(old.status===status)return res.status(200).json({ok:true,status:old.status,unchanged:true,sent:0,failed:0,warning:null});
  const update=await fetch(U+"/rest/v1/complaints?id=eq."+encodeURIComponent(complaintId),{method:"PATCH",headers:{...headers,Prefer:"return=representation"},body:JSON.stringify({status,staff_note:typeof staffNote==="string"&&staffNote.trim()?staffNote.trim():null,updated_at:new Date().toISOString()})}),updated=await update.json();
  if(!update.ok||!updated.length){console.error("GOVINTEL status PATCH failed",update.status,JSON.stringify(updated).slice(0,1200));return res.status(502).json({error:"Database could not save this status. Please refresh the Admin page and try again.",databaseStatus:update.status});}
  const c=updated[0];
  let sent=0,failed=0,warning=null;
  if(!K||!R||!F){
    warning="Status saved successfully, but email notifications are not configured.";
  }else{
    try{
      const ar=await fetch(U+"/rest/v1/staff_users?select=user_id&role=eq.admin",{headers}),admins=ar.ok?await ar.json():[];
      const ur=await fetch(U+"/auth/v1/admin/users?page=1&per_page=1000",{headers}),up=ur.ok?await ur.json():{},users=Array.isArray(up)?up:(up.users||[]);
      const adminEmails=admins.map(x=>users.find(u=>u.id===x.user_id)?.email).filter(Boolean);
      const recipients=[...new Set([old.reporter_email,...adminEmails,"krishnamoorthipranesh@gmail.com"].filter(Boolean).map(x=>String(x).toLowerCase()))];
      if(!recipients.length)warning="Status saved successfully, but no notification email recipients were found.";
      else{
        const outcomes=await Promise.allSettled(recipients.map(to=>mail(to,"GOVINTEL "+(status==="rejected"?"complaint rejected":"complaint in progress")+" · "+c.reference_code,html(c,to===String(old.reporter_email||"").toLowerCase()?"Resident":"Admin"))));
        sent=outcomes.filter(x=>x.status==="fulfilled").length;
        failed=outcomes.length-sent;
        if(failed)warning="Status saved successfully, but one or more notification emails could not be sent.";
      }
    }catch(emailError){warning="Status saved successfully, but notification email processing failed.";}
  }
  return res.status(200).json({ok:true,status:c.status,sent,failed,warning});
 }catch(error){return res.status(500).json({error:"Status update failed: "+String(error.message||"Unexpected error").slice(0,180)});}
};