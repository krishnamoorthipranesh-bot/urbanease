/* UrbanEase client. Replace the two placeholders with your Supabase project URL
   and anon/public key. Never put a service_role key in browser code. */
const SUPABASE_URL = "https://xovjlxrlskxkvzvencwb.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_m8dh9Jh3K5FqDhMsJpEBew_ScOO7gI0";
const CONFIGURED = !SUPABASE_URL.startsWith("YOUR_") && !SUPABASE_ANON_KEY.startsWith("YOUR_");
const db = CONFIGURED && window.supabase ? window.supabase.createClient(SUPABASE_URL,SUPABASE_ANON_KEY) : null;
const $ = (id)=>document.getElementById(id);
const safe = (s)=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function notice(el,msg,kind="info"){if(el)el.innerHTML=`<div class="alert alert-${kind} mb-0">${safe(msg)}</div>`}
function setupShell(){
 const nav=$("nav"); if(nav)nav.innerHTML=`<nav class="navbar navbar-expand-lg navbar-dark"><div class="container"><a class="navbar-brand fw-bold" href="index.html">UrbanEase</a><button class="navbar-toggler" data-bs-toggle="collapse" data-bs-target="#mainNav"><span class="navbar-toggler-icon"></span></button><div class="collapse navbar-collapse" id="mainNav"><div class="navbar-nav ms-auto"><a class="nav-link" href="index.html">Home</a><a class="nav-link" href="report.html">Report Issue</a><a class="nav-link" href="track.html">Track Complaint</a><a class="nav-link" href="volunteer.html">Volunteer</a><a class="nav-link" href="admin.html">Staff</a></div></div></div></nav>`;
 const foot=$("footer"); if(foot)foot.innerHTML=`<footer><div class="container text-center"><strong>UrbanEase</strong><p class="mb-0 small">Community reporting for better neighbourhoods. In an emergency, contact your local emergency services.</p></div></footer>`;
}
function requireDb(el){if(!db){notice(el,"Setup required: add your Supabase project URL and anon key in app.js, then run the SQL in schema.sql.","warning");return false}return true}
async function uploadImages(files){
 const urls=[]; for(const file of files){const ext=(file.name.split(".").pop()||"jpg").toLowerCase().replace(/[^a-z0-9]/g,"");const path=`${crypto.randomUUID()}.${ext}`;
 const {error}=await db.storage.from("complaint-images").upload(path,file,{upsert:false,contentType:file.type});
 if(error)throw error; const {data}=db.storage.from("complaint-images").getPublicUrl(path);urls.push(data.publicUrl)} return urls;
}
function initReport(){
 const form=$("reportForm");if(!form)return;
 $("gpsBtn").addEventListener("click",()=>{const hint=$("gpsHint");if(!navigator.geolocation){notice(hint,"GPS is not supported by this browser.","warning");return}
 hint.textContent="Finding location…";navigator.geolocation.getCurrentPosition(p=>{$("location").value=`GPS ${p.coords.latitude.toFixed(6)}, ${p.coords.longitude.toFixed(6)}`;hint.textContent="Location added. You can edit it.";},()=>hint.textContent="Could not access location. Enter it manually.",{enableHighAccuracy:true,timeout:10000});});
 form.addEventListener("submit",async e=>{e.preventDefault();const msg=$("reportMessage");if(!requireDb(msg))return;
 const selected=[...$("images").files];if(selected.length>3||selected.some(f=>f.size>5*1024*1024||!f.type.startsWith("image/"))){notice(msg,"Choose up to 3 image files, each no larger than 5 MB.","warning");return}
 const btn=form.querySelector("button[type=submit]");btn.disabled=true;btn.textContent="Submitting…";
 try{const image_urls=selected.length?await uploadImages(selected):[];const payload={category:$("category").value,priority:$("priority").value,title:$("title").value.trim(),description:$("description").value.trim(),location:$("location").value.trim(),ward:$("ward").value.trim()||null,landmark:$("landmark").value.trim()||null,contact_phone:$("phone").value.trim()||null,image_urls};
 const {data,error}=await db.from("complaints").insert(payload).select("reference_code").single();if(error)throw error;
 notice(msg,`Report submitted. Your reference number is ${data.reference_code}. Save it to track progress.`,"success");form.reset();
 }catch(err){notice(msg,err.message||"Could not submit the report. Please try again.","danger")}finally{btn.disabled=false;btn.textContent="Submit report"}
 });
}
function initTrack(){const form=$("trackForm");if(!form)return;form.addEventListener("submit",async e=>{e.preventDefault();const out=$("trackResult");if(!requireDb(out))return;const ref=$("complaintId").value.trim().toUpperCase();
 const {data,error}=await db.from("complaints").select("reference_code,category,title,description,location,status,created_at,updated_at,staff_note").eq("reference_code",ref).maybeSingle();
 if(error){notice(out,error.message,"danger");return}if(!data){notice(out,"No complaint found for that reference number.","warning");return}
 out.innerHTML=`<div class="card border-0 shadow-sm"><div class="card-body"><div class="d-flex justify-content-between flex-wrap gap-2"><h2 class="h5">${safe(data.title)}</h2><span class="status ${safe(data.status)}">${safe(data.status.replace("_"," "))}</span></div><p class="text-muted mb-1">${safe(data.reference_code)} · ${safe(data.category)}</p><p>${safe(data.description)}</p><p class="mb-1"><b>Location:</b> ${safe(data.location)}</p><p class="mb-1"><b>Submitted:</b> ${new Date(data.created_at).toLocaleString()}</p><p class="mb-0"><b>Last updated:</b> ${new Date(data.updated_at).toLocaleString()}</p>${data.staff_note?`<hr><b>Staff update:</b> ${safe(data.staff_note)} `:""}</div></div>`;
 });}
function initVolunteer(){const form=$("volunteerForm");if(!form)return;form.addEventListener("submit",async e=>{e.preventDefault();const msg=$("volunteerMessage");if(!requireDb(msg))return;const {error}=await db.from("volunteers").insert({full_name:$("volName").value.trim(),email:$("volEmail").value.trim(),area:$("volArea").value.trim()||null,message:$("volMessage").value.trim()||null});if(error)notice(msg,error.message,"danger");else{notice(msg,"Thank you. Your volunteer interest has been registered.","success");form.reset()}})}
function initAdmin(){const form=$("loginForm");if(!form)return;const msg=$("adminMessage");form.addEventListener("submit",async e=>{e.preventDefault();if(!requireDb(msg))return;const {error}=await db.auth.signInWithPassword({email:$("adminEmail").value,password:$("adminPassword").value});if(error)notice(msg,error.message,"danger");else{notice(msg,"Signed in.","success");loadAdmin()}});$("logoutBtn").addEventListener("click",async()=>{if(db)await db.auth.signOut();notice(msg,"Signed out.");$("adminRows").innerHTML="<tr><td colspan='5'>Sign in to load reports.</td></tr>"});db?.auth.onAuthStateChange((_event,session)=>{if(session)loadAdmin()});}
async function loadAdmin(){const body=$("adminRows");if(!body||!db)return;const {data:{session}}=await db.auth.getSession();if(!session){body.innerHTML="<tr><td colspan='5'>Please sign in.</td></tr>";return}
const {data,error}=await db.from("complaints").select("id,reference_code,title,category,location,status").order("created_at",{ascending:false}).limit(100);if(error){body.innerHTML=`<tr><td colspan="5">${safe(error.message)}</td></tr>`;return}
body.innerHTML=data.map(r=>`<tr><td>${safe(r.reference_code)}</td><td><b>${safe(r.title)}</b><br><small>${safe(r.category)}</small></td><td>${safe(r.location)}</td><td><span class="status ${safe(r.status)}">${safe(r.status.replace("_"," "))}</span></td><td><select class="form-select form-select-sm status-select" data-id="${safe(r.id)}"><option ${r.status==="submitted"?"selected":""}>submitted</option><option ${r.status==="in_progress"?"selected":""}>in_progress</option><option ${r.status==="resolved"?"selected":""}>resolved</option><option ${r.status==="rejected"?"selected":""}>rejected</option></select><button class="btn btn-sm btn-primary mt-1 update-status" data-id="${safe(r.id)}">Save</button></td></tr>`).join("");
body.querySelectorAll(".update-status").forEach(btn=>btn.addEventListener("click",async()=>{const id=btn.dataset.id;const status=body.querySelector(`.status-select[data-id="${id}"]`).value;const {error}=await db.from("complaints").update({status}).eq("id",id);if(error)notice($("adminMessage"),error.message,"danger");else{notice($("adminMessage"),"Complaint status updated.","success");loadAdmin()}}));}
document.addEventListener("DOMContentLoaded",()=>{setupShell();initReport();initTrack();initVolunteer();initAdmin()});