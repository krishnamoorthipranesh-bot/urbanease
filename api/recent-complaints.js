// Public, minimal recent-complaint feed for the community dashboard.
const U=process.env.SUPABASE_URL||"https://xovjlxrlskxkvzvencwb.supabase.co";
const K=process.env.SUPABASE_SERVICE_ROLE_KEY;
module.exports=async function(req,res){
  res.setHeader("Cache-Control","no-store");
  res.setHeader("X-Content-Type-Options","nosniff");
  if(req.method!=="GET")return res.status(405).json({error:"Method not allowed."});
  if(!K)return res.status(503).json({error:"Complaint feed is not configured."});
  try{
    const response=await fetch(U+"/rest/v1/complaints?select=title,location&order=created_at.desc&limit=10",{
      headers:{apikey:K,Authorization:"Bearer "+K,Accept:"application/json"}
    });
    const rows=await response.json().catch(()=>[]);
    if(!response.ok||!Array.isArray(rows)){
      console.error("Recent complaints query failed",response.status);
      return res.status(502).json({error:"Recent complaints could not be loaded."});
    }
    return res.status(200).json({complaints:rows.map(row=>({
      title:String(row.title||"").slice(0,120),
      location:String(row.location||"").slice(0,300)
    }))});
  }catch(error){
    console.error("Recent complaints feed failed",error);
    return res.status(500).json({error:"Recent complaints could not be loaded."});
  }
};
