// Public complaint intake with server-side Admin email notifications.
const U=process.env.SUPABASE_URL||"https://xovjlxrlskxkvzvencwb.supabase.co";
const K=process.env.SUPABASE_SERVICE_ROLE_KEY;
const R=process.env.RESEND_API_KEY;
const F=process.env.RESEND_FROM_EMAIL;
const SITE="https://urbanease-flax.vercel.app";
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;',"'":"&#39;"}[c]));
const validEmail=v=>typeof v==="string"&&v.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
module.exports=async function(req,res){
 res.setHeader("Cache-Control","no-store");
 if(req.method!=="POST")return res.status(405).json({error:"Method not allowed."});
 if(!K||!R||!F)return res.status(503).json({error:"Admin email service is not configured. Verify RESEND_API_KEY and RESEND_FROM_EMAIL in Vercel."});
 try{
  const b=req.body||{},category=String(b.category||"").trim(),priority=String(b.priority||"Normal"),title=String(b.title||"").trim(),description=String(b.description||"").trim(),location=String(b.location||"").trim(),reporter_email=String(b.reporter_email||"").trim().toLowerCase();
  if(category.length<2||category.length>80||!["Normal","High","Urgent","Critical"].includes(priority)||title.length<3||title.length>120||description.length<5||description.length>2000||location.length<2||location.length>300||!validEmail(reporter_email))return res.status(400).json({error:"Please check the required report fields."});
  const reference_code=String(b.reference_code||"");
  if(!/^UE-[A-F0-9]{10}$/.test(reference_code))return res.status(400).json({error:"Invalid complaint reference."});
  const headers={apikey:K,Authorization:"Bearer "+K,"Content-Type":"application/json"};
  const payload={reference_code,category,priority,title,description,location,reporter_email,ward:b.ward||null,landmark:b.landmark||null,contact_phone:b.contact_phone||null,image_urls:Array.isArray(b.image_urls)?b.image_urls.slice(0,3):[]};
  const inserted=await fetch(U+"/rest/v1/complaints",{method:"POST",headers:{...headers,Prefer:"return=representation"},body:JSON.stringify(payload)});
  const rows=await inserted.json().catch(()=>[]);
  if(!inserted.ok||!Array.isArray(rows)||!rows[0])return res.status(502).json({error:"Could not save the complaint. Please try again."});
  const c=rows[0];
  const [adminsResp,usersResp]=await Promise.all([
   fetch(U+"/rest/v1/staff_users?select=user_id&role=eq.admin",{headers}),
   fetch(U+"/auth/v1/admin/users?page=1&per_page=1000",{headers})
  ]);
  const admins=adminsResp.ok?await adminsResp.json():[];
  const up=usersResp.ok?await usersResp.json():{};
  const users=Array.isArray(up)?up:(up.users||[]);
  const adminEmails=admins.map(a=>users.find(u=>u.id===a.user_id)?.email).filter(validEmail);
  // Keep the configured primary Admin informed even if the membership lookup is temporarily incomplete.
  adminEmails.push("kkpranesh4@gmail.com");
  const recipients=[...new Set(adminEmails.map(x=>x.toLowerCase()))];
  const from=F.includes("<")?F:"GOVINTEL <"+F+">";
  const html='<div style="font-family:Arial,sans-serif;background:#f2f6f8;padding:24px;color:#203044"><div style="max-width:680px;margin:auto;background:#fff;border-radius:10px;overflow:hidden;border:1px solid #dce5e9"><header style="background:#173b61;color:#fff;padding:22px"><b>GOVINTEL · NEW COMPLAINT</b><h2 style="margin:10px 0 0">A new civic report was submitted</h2></header><main style="padding:24px"><p>A new complaint requires Admin review.</p><table style="width:100%;border-collapse:collapse">'+[["Reference",c.reference_code],["Department",c.category],["Priority",c.priority],["Title",c.title],["Description",c.description],["Location",c.location],["Ward",c.ward||"Not provided"],["Landmark",c.landmark||"Not provided"],["Reporter email",c.reporter_email],["Contact phone",c.contact_phone||"Not provided"],["Submitted",new Date(c.created_at).toLocaleString("en-IN")]].map(([k,v])=>'<tr><td style="padding:9px;border-bottom:1px solid #e7edf0;color:#607080;width:130px;vertical-align:top">'+esc(k)+'</td><td style="padding:9px;border-bottom:1px solid #e7edf0;white-space:pre-wrap">'+esc(v)+'</td></tr>').join("")+'</table><p style="margin-top:24px"><a href="'+SITE+'/admin.html?complaint='+encodeURIComponent(c.id)+'" style="display:inline-block;background:#176b50;color:white;padding:12px 20px;border-radius:6px;text-decoration:none;font-weight:bold">View Complaint in Admin Dashboard</a></p><small style="color:#6b7883">Automated GOVINTEL notification. This is not an official government communication.</small></main></div></div>';
  const outcomes=await Promise.allSettled(recipients.map(to=>fetch("https://api.resend.com/emails",{method:"POST",headers:{Authorization:"Bearer "+R,"Content-Type":"application/json"},body:JSON.stringify({from,to:[to],subject:"GOVINTEL · New complaint "+c.reference_code,html})}).then(async r=>{if(!r.ok)throw new Error("Resend "+r.status);return r.json();})));
  const failed=outcomes.filter(x=>x.status==="rejected").length;
  return res.status(failed?207:201).json({ok:true,reference_code:c.reference_code,emails_sent:outcomes.length-failed,email_failures:failed,warning:failed?"Complaint saved, but one or more Admin emails failed. Check Resend sender verification and delivery logs.":null});
 }catch(e){return res.status(500).json({error:"Complaint submission failed: "+String(e.message||"Unexpected error").slice(0,160)});}
};