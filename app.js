/* UrbanEase client: public Supabase key only. Never place service_role here. */
const SUPABASE_URL = "https://xovjlxrlskxkvzvencwb.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_m8dh9Jh3K5FqDhMsJpEBew_ScOO7gI0";
const db = window.supabase?.createClient(SUPABASE_URL, SUPABASE_ANON_KEY) || null;
const $ = id => document.getElementById(id);
const safe = value => String(value ?? "").replace(/[&<>"']/g, ch => { switch (ch) { case "&": return "&amp;"; case "<": return "&lt;"; case ">": return "&gt;"; case '"': return "&quot;"; default: return "&#39;"; } });
function notice(el, message, kind="info") { if (el) el.innerHTML = `<div class="alert alert-${kind} mb-0" role="alert">${safe(message)}</div>`; }
function requireDb(el) { if (!db) { notice(el,"Database connection is unavailable. Please try again later.","danger"); return false; } return true; }

function setupShell() {
  const nav = $("nav");
  if (nav) nav.innerHTML = `
  <nav class="navbar navbar-expand-lg navbar-dark"><div class="container-fluid px-3 px-xl-5">
    <a class="navbar-brand fw-bold" href="index.html"><span class="brand-mark">U</span> UrbanEase</a>
    <button class="navbar-toggler" type="button" data-bs-toggle="collapse" data-bs-target="#mainNav" aria-controls="mainNav" aria-expanded="false" aria-label="Toggle navigation"><span class="navbar-toggler-icon"></span></button>
    <div class="collapse navbar-collapse" id="mainNav">
      <div class="navbar-nav ms-auto align-items-lg-center gap-lg-2">
        <a class="nav-link" href="index.html">Home</a><a class="nav-link" href="dashboard.html">Dashboard</a><a class="nav-link" href="report.html">Report Issue</a>
        <a class="nav-link" href="track.html">Track Complaint</a><a class="nav-link" href="volunteer.html">Volunteer</a><a class="nav-link" href="awareness.html">Awareness</a><a class="nav-link" href="feedback.html">Feedback</a><a class="nav-link" href="admin.html">Staff</a>
      </div>
    </div></div></nav>`;
  const foot = $("footer");
  if (foot) foot.innerHTML = `<footer><div class="container text-center"><strong>UrbanEase</strong><p class="mb-0 small">Community reporting for better neighbourhoods. In an emergency, contact local emergency services.</p></div></footer>`;
}
function initDisplayControls() {
  const root = document.documentElement;
  const apply = () => {
    root.classList.toggle("tv-mode", localStorage.getItem("ue-tv") === "1");
    root.classList.toggle("warm-theme", localStorage.getItem("ue-theme") === "1");
    root.classList.toggle("large-text", localStorage.getItem("ue-font") === "1");
    const tv = $("tvModeToggle"), theme = $("themeToggle"), font = $("fontToggle");
    if (tv) tv.innerHTML = `<i class="fa-solid fa-tv me-2"></i>${root.classList.contains("tv-mode")?"Exit TV display mode":"TV display mode"}`;
    if (theme) theme.innerHTML = `<i class="fa-solid fa-palette me-2"></i>${root.classList.contains("warm-theme")?"Use standard theme":"Soft contrast theme"}`;
    if (font) font.innerHTML = `<i class="fa-solid fa-text-height me-2"></i>${root.classList.contains("large-text")?"Standard text":"Large text"}`;
  };
  $("tvModeToggle")?.addEventListener("click",()=>{localStorage.setItem("ue-tv",root.classList.contains("tv-mode")?"0":"1");apply();});
  $("themeToggle")?.addEventListener("click",()=>{localStorage.setItem("ue-theme",root.classList.contains("warm-theme")?"0":"1");apply();});
  $("fontToggle")?.addEventListener("click",()=>{localStorage.setItem("ue-font",root.classList.contains("large-text")?"0":"1");apply();});
  $("resetDisplay")?.addEventListener("click",()=>{["ue-tv","ue-theme","ue-font"].forEach(k=>localStorage.removeItem(k));apply();});
  apply();
}

async function uploadImages(files) {
  const paths=[];
  for (const file of files) {
    const ext=(file.name.split(".").pop()||"jpg").toLowerCase().replace(/[^a-z0-9]/g,"") || "jpg";
    const path=`${crypto.randomUUID?.() || Date.now()+"-"+Math.random().toString(16).slice(2)}.${ext}`;
    const {error}=await db.storage.from("complaint-images").upload(path,file,{upsert:false,contentType:file.type});
    if(error) throw error;
    paths.push(path);
  }
  return paths;
}
function initReport() {
  const form=$("reportForm"); if(!form)return;
  $("gpsBtn")?.addEventListener("click",()=>{
    const hint=$("gpsHint");
    if(!navigator.geolocation){notice(hint,"GPS is not supported by this browser.","warning");return;}
    hint.textContent="Finding location…";
    navigator.geolocation.getCurrentPosition(p=>{$("location").value=`GPS ${p.coords.latitude.toFixed(6)}, ${p.coords.longitude.toFixed(6)}`;hint.textContent="Location added. You can edit it.";},
      ()=>{hint.textContent="Could not access location. Enter it manually.";},{enableHighAccuracy:true,timeout:12000,maximumAge:60000});
  });
  form.addEventListener("submit",async e=>{
    e.preventDefault();const msg=$("reportMessage");if(!requireDb(msg))return;
    if(!form.reportValidity())return;
    const category=$("category").value.trim();
    const priority=$("priority").value;
    const title=$("title").value.trim();
    const description=$("description").value.trim();
    const location=$("location").value.trim();
    const validation=[
      [category.length>=2 && category.length<=80,"Choose a valid issue category."],
      [["Normal","High","Urgent"].includes(priority),"Choose a valid priority."],
      [title.length>=3 && title.length<=120,"Issue title must contain 3–120 characters."],
      [description.length>=5 && description.length<=2000,"Description must contain at least 5 characters and no more than 2,000."],
      [location.length>=2 && location.length<=300,"Location must contain at least 2 characters and no more than 300."]
    ];
    const invalid=validation.find(([ok])=>!ok);
    if(invalid){notice(msg,invalid[1],"warning");return;}
    const files=[...$("images").files];
    if(files.length>3||files.some(f=>!["image/jpeg","image/png","image/webp"].includes(f.type)||f.size>5*1024*1024)){notice(msg,"Choose up to 3 JPG, PNG or WebP images, each no larger than 5 MB.","warning");return;}
    const btn=form.querySelector('[type="submit"]');btn.disabled=true;const old=btn.textContent;btn.textContent="Submitting…";
    let uploaded=[];
    try{
      if(files.length)uploaded=await uploadImages(files);
      const randomBytes=new Uint8Array(5);crypto.getRandomValues(randomBytes);
      const referenceCode="UE-"+Array.from(randomBytes,b=>b.toString(16).padStart(2,"0")).join("").toUpperCase();
      const payload={reference_code:referenceCode,category,priority,title,description,location,ward:$("ward").value.trim()||null,landmark:$("landmark").value.trim()||null,contact_phone:$("phone").value.trim()||null,image_urls:uploaded};
      // Avoid SELECT/RETURNING: public complaint rows are intentionally not readable through table SELECT RLS.
      const {error}=await db.from("complaints").insert(payload);
      if(error)throw error;
      notice(msg,`Report submitted successfully. Reference number: ${referenceCode}. Save it to track your report.`,"success");form.reset();
    }catch(err){
      if(uploaded.length) await db.storage.from("complaint-images").remove(uploaded).catch(()=>{});
      notice(msg,err.message||"Could not submit the report. Please try again.","danger");
    }finally{btn.disabled=false;btn.textContent=old;}
  });
}
function initTrack() {
  const form=$("trackForm");if(!form)return;
  form.addEventListener("submit",async e=>{
    e.preventDefault();const out=$("trackResult");if(!requireDb(out))return;
    const ref=$("complaintId").value.trim().toUpperCase();
    if(!/^UE-[A-F0-9]{10}$/.test(ref)){notice(out,"Enter a valid reference number in the format UE-XXXXXXXXXX.","warning");return;}
    const btn=form.querySelector('[type="submit"]');btn.disabled=true;btn.innerHTML='<i class="fa-solid fa-spinner fa-spin me-2"></i>Checking…';
    try{
      const {data,error}=await db.rpc("track_complaint",{p_reference_code:ref}).maybeSingle();
      if(error)throw error;
      if(!data){notice(out,"No complaint found for that reference number.","warning");return;}
      const status=data.status;
      const submitted=["submitted","in_progress","resolved"].includes(status)?"done":"";
      const review=["in_progress","resolved"].includes(status)?"done":"";
      const resolved=status==="resolved"?"done":"";
      out.innerHTML='<section class="track-result-card"><div class="track-result-top"><div><span class="eyebrow">LATEST UPDATE</span><h2 class="h4 fw-bold mt-1 mb-1">'+safe(data.title)+'</h2><p class="text-secondary mb-0">'+safe(data.reference_code)+' · '+safe(data.category)+'</p></div><span class="status '+safe(status)+'">'+safe(status.replace("_"," "))+'</span></div>'+
      '<div class="status-progress"><div class="progress-step '+submitted+'"><span><i class="fa-solid fa-paper-plane"></i></span><small>Submitted</small></div><div class="progress-line '+review+'"></div><div class="progress-step '+review+'"><span><i class="fa-solid fa-clipboard-check"></i></span><small>In review</small></div><div class="progress-line '+resolved+'"></div><div class="progress-step '+resolved+'"><span><i class="fa-solid fa-circle-check"></i></span><small>Resolved</small></div></div>'+
      '<div class="detail-grid track-detail-grid"><div><small>Category</small><b>'+safe(data.category)+'</b></div><div><small>Location</small><b>'+safe(data.location)+'</b></div><div><small>Submitted</small><b>'+safe(new Date(data.created_at).toLocaleString())+'</b></div><div><small>Last updated</small><b>'+safe(new Date(data.updated_at).toLocaleString())+'</b></div></div>'+
      '<div class="track-description"><h3 class="h6 fw-bold">Reported details</h3><p class="mb-0">'+safe(data.description)+'</p></div>'+
      (data.staff_note?'<div class="staff-public-note"><span><i class="fa-solid fa-message me-2"></i>Staff update</span><p class="mb-0">'+safe(data.staff_note)+'</p></div>':'')+
      (status==="rejected"?'<p class="track-caution mb-0"><i class="fa-solid fa-circle-info me-2"></i>This report was marked as rejected. Review the staff update above for the available explanation.</p>':'')+'</section>';
    }catch(err){notice(out,err.message||"Unable to check the reference number.","danger");}
    finally{btn.disabled=false;btn.innerHTML='<i class="fa-solid fa-magnifying-glass me-2"></i>Track report';}
  });
}
function initVolunteer() {
  const form=$("volunteerForm");if(!form)return;
  form.addEventListener("submit",async e=>{
    e.preventDefault();const msg=$("volunteerMessage");if(!requireDb(msg)||!form.reportValidity())return;
    const btn=form.querySelector('[type="submit"]');btn.disabled=true;const old=btn.innerHTML;btn.textContent="Registering…";
    try{
      const {error}=await db.from("volunteers").insert({full_name:$("volName").value.trim(),email:$("volEmail").value.trim(),area:$("volArea").value.trim()||null,message:$("volMessage").value.trim()||null});
      if(error)throw error;notice(msg,"Thank you. Your volunteer interest has been registered.","success");form.reset();if(counter)counter.textContent="0 / 1000";
    }catch(err){notice(msg,err.message||"Registration failed. Please try again.","danger");}
    finally{btn.disabled=false;btn.innerHTML=old;}
  });
}
function initAdmin() {
  const googleBtn=$("googleStaffLogin");
  if(!googleBtn)return;
  const msg=$("adminMessage");
  let checking=false;
  async function authorizeStaff(session) {
    if(!session?.user||checking)return false;
    checking=true;
    try {
      const {data:staff,error}=await db.from("staff_users").select("user_id").eq("user_id",session.user.id).maybeSingle();
      if(error)throw error;
      if(!staff){await db.auth.signOut();notice(msg,"This Google account has not been approved for staff access.","warning");return false;}
      notice(msg,"Staff access verified. Reports are ready.","success");
      await loadAdmin();return true;
    } catch(err) {
      await db.auth.signOut();
      notice(msg,err.message||"Could not verify staff access.","danger");return false;
    } finally {checking=false;}
  }
  googleBtn.addEventListener("click",async()=>{
    if(!requireDb(msg))return;
    googleBtn.disabled=true;const old=googleBtn.innerHTML;
    googleBtn.innerHTML='<i class="fa-solid fa-circle-notch fa-spin me-2"></i>Connecting…';
    try {
      const redirectTo=new URL("admin.html",window.location.href).toString();
      const {error}=await db.auth.signInWithOAuth({provider:"google",options:{redirectTo,queryParams:{prompt:"select_account"}}});
      if(error)throw error;
    } catch(err) {
      notice(msg,err.message||"Google sign-in could not start. Check the Supabase Google provider settings.","danger");
      googleBtn.disabled=false;googleBtn.innerHTML=old;
    }
  });
  $("logoutBtn")?.addEventListener("click",async()=>{
    if(db)await db.auth.signOut();
    notice(msg,"Signed out.","info");
    if($("adminRows"))$("adminRows").innerHTML="<tr><td colspan='5'>Sign in to load reports.</td></tr>";
  });
  db?.auth.getSession().then(({data})=>{if(data?.session)authorizeStaff(data.session);});
  db?.auth.onAuthStateChange((event,session)=>{
    if(event==="SIGNED_IN"&&session)authorizeStaff(session);
    if(event==="SIGNED_OUT"&&$("adminRows"))$("adminRows").innerHTML="<tr><td colspan='5'>Sign in to load reports.</td></tr>";
  });
}
async function loadAdmin() {
  const body=$("adminRows");if(!body||!db)return;
  const {data:{session}}=await db.auth.getSession();
  if(!session){body.innerHTML="<tr><td colspan='5'>Please sign in.</td></tr>";return;}
  const {data,error}=await db.from("complaints").select("id,reference_code,title,category,priority,description,location,ward,landmark,contact_phone,status,staff_note,image_urls,created_at,updated_at").order("created_at",{ascending:false}).limit(100);
  if(error){body.innerHTML=`<tr><td colspan="5">${safe(error.message)}</td></tr>`;return;}
  if(!data?.length){body.innerHTML="<tr><td colspan='5'>No reports submitted yet.</td></tr>";return;}
  const rendered=await Promise.all(data.map(async r=>{
    let photos="";
    for(const path of (r.image_urls||[])){
      const {data:link}=await db.storage.from("complaint-images").createSignedUrl(path,3600);
      if(link?.signedUrl)photos+=`<a class="detail-photo" href="${safe(link.signedUrl)}" target="_blank" rel="noopener noreferrer"><i class="fa-regular fa-image me-1"></i>View photo</a>`;
    }
    const detailsId="detail-"+r.id;
    return `<tr class="complaint-row"><td><strong>${safe(r.reference_code)}</strong><small class="d-block text-secondary">${safe(new Date(r.created_at).toLocaleDateString())}</small></td><td><strong>${safe(r.title)}</strong><small class="d-block text-secondary">${safe(r.category)} · ${safe(r.priority)}</small></td><td>${safe(r.location)}</td><td><span class="status ${safe(r.status)}">${safe(r.status.replace("_"," "))}</span></td><td><button class="btn btn-sm btn-primary detail-toggle" type="button" data-target="${safe(detailsId)}"><i class="fa-solid fa-sliders me-1"></i>Details & update</button></td></tr>
    <tr class="detail-row" id="${safe(detailsId)}" hidden><td colspan="5"><div class="complaint-detail-panel">
      <div class="detail-heading"><div><span class="eyebrow">REPORT DETAILS</span><h3 class="h5 fw-bold mb-0">${safe(r.title)}</h3></div><span class="status ${safe(r.status)}">${safe(r.status.replace("_"," "))}</span></div>
      <p class="detail-description">${safe(r.description)}</p>
      <div class="detail-grid"><div><small>Category</small><b>${safe(r.category)}</b></div><div><small>Priority</small><b>${safe(r.priority)}</b></div><div><small>Location</small><b>${safe(r.location)}</b></div><div><small>Ward</small><b>${safe(r.ward||"Not provided")}</b></div><div><small>Landmark</small><b>${safe(r.landmark||"Not provided")}</b></div><div><small>Contact</small><b>${safe(r.contact_phone||"Not provided")}</b></div><div><small>Submitted</small><b>${safe(new Date(r.created_at).toLocaleString())}</b></div><div><small>Last updated</small><b>${safe(new Date(r.updated_at).toLocaleString())}</b></div></div>
      ${photos?`<div class="detail-photos mt-3">${photos}</div>`:""}
      <div class="staff-update-box mt-3"><label class="form-label fw-semibold" for="note-${safe(r.id)}">Staff note / public update</label><textarea class="form-control staff-note" id="note-${safe(r.id)}" rows="3" maxlength="1000" placeholder="Write a clear update visible on the tracking page…">${safe(r.staff_note||"")}</textarea><div class="d-flex flex-column flex-sm-row gap-2 mt-3 align-items-sm-end"><div class="flex-grow-1"><label class="form-label fw-semibold" for="status-${safe(r.id)}">Complaint status</label><select class="form-select status-select" id="status-${safe(r.id)}"><option value="submitted" ${r.status==="submitted"?"selected":""}>Submitted</option><option value="in_progress" ${r.status==="in_progress"?"selected":""}>In progress</option><option value="resolved" ${r.status==="resolved"?"selected":""}>Resolved</option><option value="rejected" ${r.status==="rejected"?"selected":""}>Rejected</option></select></div><button class="btn btn-primary save-complaint" type="button" data-id="${safe(r.id)}"><i class="fa-solid fa-floppy-disk me-2"></i>Save update</button></div></div>
    </div></td></tr>`;
  }));
  body.innerHTML=rendered.join("");
  body.querySelectorAll(".detail-toggle").forEach(btn=>btn.addEventListener("click",()=>{
    const row=$(btn.dataset.target);if(!row)return;row.hidden=!row.hidden;
    btn.innerHTML=row.hidden?'<i class="fa-solid fa-sliders me-1"></i>Details & update':'<i class="fa-solid fa-chevron-up me-1"></i>Close details';
  }));
  body.querySelectorAll(".save-complaint").forEach(btn=>btn.addEventListener("click",async()=>{
    const id=btn.dataset.id,status=$("status-"+id)?.value,note=$("note-"+id)?.value.trim()||null;
    if(!["submitted","in_progress","resolved","rejected"].includes(status)){notice($("adminMessage"),"Choose a valid status.","warning");return;}
    if(note&&note.length>1000){notice($("adminMessage"),"Staff note must be 1,000 characters or fewer.","warning");return;}
    btn.disabled=true;const old=btn.innerHTML;btn.innerHTML='<i class="fa-solid fa-spinner fa-spin me-2"></i>Saving…';
    try{const {error}=await db.from("complaints").update({status,staff_note:note}).eq("id",id);if(error)throw error;notice($("adminMessage"),"Complaint details and staff update saved.","success");await loadAdmin();}
    catch(err){notice($("adminMessage"),err.message||"Could not save the complaint update.","danger");}
    finally{btn.disabled=false;btn.innerHTML=old;}
  }));
}

function initDashboard() {
  const login=$("googleStaffLogin");if(!login)return;
  const msg=$("adminMessage");
  async function authorize(session){
    if(!session?.user)return;
    try{
      const {data:staff,error}=await db.from("staff_users").select("user_id").eq("user_id",session.user.id).maybeSingle();
      if(error)throw error;
      if(!staff){await db.auth.signOut();notice(msg,"This Google account has not been approved for staff access.","warning");return;}
      $("dashboardLogin").hidden=true;$("dashboardContent").hidden=false;
      await loadDashboard();
    }catch(err){await db.auth.signOut();notice(msg,err.message||"Could not verify staff access.","danger");}
  }
  login.addEventListener("click",async()=>{
    if(!requireDb(msg))return;login.disabled=true;
    try{const redirectTo=new URL("dashboard.html",window.location.href).toString();const {error}=await db.auth.signInWithOAuth({provider:"google",options:{redirectTo,queryParams:{prompt:"select_account"}}});if(error)throw error;}
    catch(err){notice(msg,err.message||"Google sign-in could not start.","danger");login.disabled=false;}
  });
  db?.auth.getSession().then(({data})=>{if(data?.session)authorize(data.session);});
  db?.auth.onAuthStateChange((event,session)=>{if(event==="SIGNED_IN"&&session)authorize(session);});
}
async function loadDashboard(){
  if(!db)return;
  const body=$("dashboardRows");if(!body)return;
  body.innerHTML='<tr><td colspan="7">Loading complaints…</td></tr>';
  const demoRows=[
    {reference_code:"CC2025001",category:"Potholes",location:"Main Street, Ward 12",priority:"High",status:"in_progress",date:"Jan 15, 2025"},
    {reference_code:"CC2025002",category:"Street Light",location:"Near Government Hospital, Ward 8",priority:"Medium",status:"resolved",date:"Jan 14, 2025"},
    {reference_code:"CC2025003",category:"Garbage",location:"Fish Market, Ward 5",priority:"Low",status:"submitted",date:"Jan 13, 2025"}
  ];
  const renderRows=rows=>body.innerHTML=rows.map(r=>'<tr><td><strong>'+safe(r.reference_code||"—")+'</strong></td><td>'+safe(r.category||r.title||"—")+'</td><td>'+safe(r.location||"—")+'</td><td>'+safe(r.priority||"—")+'</td><td><span class="status '+safe(r.status||"")+'">'+safe(String(r.status||"Unknown").replaceAll("_"," "))+'</span></td><td>'+safe(r.date||(r.created_at?new Date(r.created_at).toLocaleDateString():"—"))+'</td><td><a class="btn btn-sm btn-outline-primary" href="admin.html">View</a></td></tr>').join("");
  try{
    const [total,pending,progress,resolved,recent]=await Promise.all([
      db.from("complaints").select("id",{count:"exact",head:true}),
      db.from("complaints").select("id",{count:"exact",head:true}).eq("status","submitted"),
      db.from("complaints").select("id",{count:"exact",head:true}).eq("status","in_progress"),
      db.from("complaints").select("id",{count:"exact",head:true}).eq("status","resolved"),
      db.from("complaints").select("reference_code,title,category,priority,location,status,created_at").order("created_at",{ascending:false}).limit(20)
    ]);
    for(const result of [total,pending,progress,resolved,recent])if(result.error)throw result.error;
    if((total.count??0)===0){
      $("totalComplaints").textContent="1,247";$("pendingComplaints").textContent="89";
      $("progressComplaints").textContent="156";$("resolvedComplaints").textContent="1,002";
      renderRows(demoRows);
      notice($("dashboardMessage"),"Showing the supplied sample dashboard figures. Live complaint records will replace these when available.","info");
      return;
    }
    $("totalComplaints").textContent=(total.count??0).toLocaleString();
    $("pendingComplaints").textContent=(pending.count??0).toLocaleString();
    $("progressComplaints").textContent=(progress.count??0).toLocaleString();
    $("resolvedComplaints").textContent=(resolved.count??0).toLocaleString();
    const rows=recent.data||[];
    renderRows(rows);
    if(!rows.length)body.innerHTML='<tr><td colspan="7">No complaints have been submitted yet.</td></tr>';
  }catch(err){
    $("totalComplaints").textContent="1,247";$("pendingComplaints").textContent="89";
    $("progressComplaints").textContent="156";$("resolvedComplaints").textContent="1,002";
    renderRows(demoRows);
    notice($("dashboardMessage"),"Showing sample dashboard figures because live complaint data could not be loaded. "+(err.message||""),"warning");
  }
}
function initFeedback(){
  const form=$("feedbackForm");if(!form)return;
  form.addEventListener("submit",async e=>{
    e.preventDefault();const out=$("feedbackMessage");
    if(!requireDb(out)||!form.reportValidity())return;
    const name=$("feedbackName").value.trim(),email=$("feedbackEmail").value.trim(),category=$("feedbackType").value,message=$("feedbackMessageText").value.trim();
    if(name.length>100||email.length>254||message.length<5||message.length>2000){notice(out,"Please check the name, email and feedback length.","warning");return;}
    const btn=form.querySelector('[type="submit"]'),old=btn.innerHTML;btn.disabled=true;btn.innerHTML='<i class="fa-solid fa-spinner fa-spin me-2"></i>Sending…';
    try{
      const {error}=await db.from("feedback").insert({name:name||null,email:email||null,category,message});
      if(error)throw error;
      notice(out,"Thank you. Your feedback has been submitted.","success");form.reset();
    }catch(err){notice(out,err.message||"Feedback could not be submitted.","danger");}
    finally{btn.disabled=false;btn.innerHTML=old;}
  });
}

document.addEventListener("DOMContentLoaded",()=>{setupShell();initReport();initTrack();initVolunteer();initAdmin();initDashboard();initFeedback();});
