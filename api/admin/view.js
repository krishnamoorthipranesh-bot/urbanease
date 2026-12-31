// Mark the first Normal Officer review of a complaint.
const U=process.env.SUPABASE_URL||"https://xovjlxrlskxkvzvencwb.supabase.co";
const A=process.env.SUPABASE_ANON_KEY||"sb_publishable_m8dh9Jh3K5FqDhMsJpEBew_ScOO7gI0";
module.exports=async function(req,res){
 res.setHeader("Cache-Control","no-store");
 if(req.method!=="POST")return res.status(405).json({error:"Method not allowed."});
 const token=(req.headers.authorization||"").startsWith("Bearer ")?req.headers.authorization.slice(7):"";
 if(!token)return res.status(401).json({error:"Sign in first."});
 try{
  const auth=await fetch(U+"/auth/v1/user",{headers:{apikey:A,Authorization:"Bearer "+token}});
  if(!auth.ok)return res.status(401).json({error:"Session expired."});
  const user=await auth.json(),body=req.body||{},id=String(body.complaintId||"");
  if(!/^[0-9a-f-]{36}$/i.test(id))return res.status(400).json({error:"Invalid complaint."});
  const headers={apikey:A,Authorization:"Bearer "+token,"Content-Type":"application/json"};
  const roleResponse=await fetch(U+"/rest/v1/staff_users?select=role&user_id=eq."+encodeURIComponent(user.id),{headers});
  const roles=await roleResponse.json();
  if(!roleResponse.ok||!roles.some(x=>x.role==="staff"))return res.status(403).json({error:"Only a Normal Officer can record first review."});
  const marked=await fetch(U+"/rest/v1/rpc/mark_complaint_viewed",{method:"POST",headers,body:JSON.stringify({p_complaint_id:id})});
  const result=await marked.json().catch(()=>null);
  if(!marked.ok)return res.status(502).json({error:"Could not record officer review."});
  return res.status(200).json({ok:true,recorded:result===true});
 }catch(e){return res.status(500).json({error:"Could not record officer review."});}
};
