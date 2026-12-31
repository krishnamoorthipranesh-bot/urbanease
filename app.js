/* GOVINTEL client: public Supabase key only. Never place service_role here. */
const SUPABASE_URL = "https://xovjlxrlskxkvzvencwb.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_m8dh9Jh3K5FqDhMsJpEBew_ScOO7gI0";
const db = window.supabase?.createClient(SUPABASE_URL, SUPABASE_ANON_KEY) || null;
let currentPortalRole = null;
const $ = id => document.getElementById(id);
const safe = value => String(value ?? "").replace(/[&<>"']/g, ch => { switch (ch) { case "&": return "&amp;"; case "<": return "&lt;"; case ">": return "&gt;"; case '"': return "&quot;"; default: return "&#39;"; } });
const PRIORITY_LEVELS = {
  Normal: {key:"normal", warning:"LOW"},
  High: {key:"high", warning:"ELEVATED"},
  Urgent: {key:"urgent", warning:"HIGH"},
  Critical: {key:"critical", warning:"CRITICAL"}
};
function priorityBadge(value) {
  const level=PRIORITY_LEVELS[value]||PRIORITY_LEVELS.Normal;
  const label=PRIORITY_LEVELS[value]?value:"Normal";
  return '<span class="priority-badge priority-'+level.key+'" role="status" aria-label="'+safe(label)+' priority, '+level.warning+' warning level"><span class="priority-light" aria-hidden="true"></span><strong>'+safe(label)+'</strong><small>WARNING · '+level.warning+'</small></span>';
}
function notice(el, message, kind="info") { if (el) el.innerHTML = `<div class="alert alert-${kind} mb-0" role="alert">${safe(message)}</div>`; }
function requireDb(el) { if (!db) { notice(el,"Database connection is unavailable. Please try again later.","danger"); return false; } return true; }

function setupShell() {
  const nav = $("nav");
  if (nav) nav.innerHTML = `
  <nav class="navbar navbar-expand-lg navbar-dark"><div class="container-fluid px-3 px-xl-5">
    <a class="navbar-brand fw-bold" href="index.html"><span class="brand-mark">G</span> GOVINTEL</a>
    <button class="navbar-toggler" type="button" data-bs-toggle="collapse" data-bs-target="#mainNav" aria-controls="mainNav" aria-expanded="false" aria-label="Toggle navigation"><span class="navbar-toggler-icon"></span></button>
    <div class="collapse navbar-collapse" id="mainNav">
      <div class="navbar-nav ms-auto align-items-lg-center gap-lg-2">
        <a class="nav-link" href="index.html">Home</a><a class="nav-link" href="dashboard.html">Dashboard</a><a class="nav-link" href="report.html">Report Issue</a>
        <a class="nav-link" href="track.html">Track Complaint</a><a class="nav-link" href="volunteer.html">Volunteer</a><a class="nav-link" href="awareness.html">Awareness</a><a class="nav-link" href="feedback.html">Feedback</a><a class="nav-link" id="adminNavLink" href="admin.html">Admin Login</a>
      </div>
    </div></div></nav>`;
  const foot = $("footer");
  if (foot) foot.innerHTML = `<footer><div class="container text-center"><strong>GOVINTEL</strong><p class="mb-0 small">Community reporting for better neighbourhoods. In an emergency, contact local emergency services.</p></div></footer>`;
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
  const priority=$("priority"), priorityPreview=$("priorityPreview");
  const updatePriorityPreview=()=>{if(priorityPreview)priorityPreview.innerHTML=priorityBadge(priority?.value||"Normal");};
  priority?.addEventListener("change",updatePriorityPreview);updatePriorityPreview();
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
    const reporterEmail=$("reporterEmail").value.trim().toLowerCase();
    const validation=[
      [category.length>=2 && category.length<=80,"Choose a valid issue category."],
      [["Normal","High","Urgent","Critical"].includes(priority),"Choose a valid priority."],
      [title.length>=3 && title.length<=120,"Issue title must contain 3–120 characters."],
      [description.length>=5 && description.length<=2000,"Description must contain at least 5 characters and no more than 2,000."],
      [location.length>=2 && location.length<=300,"Location must contain at least 2 characters and no more than 300."],
      [/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(reporterEmail)&&reporterEmail.length<=254,"Enter a valid email address."]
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
      const payload={reference_code:referenceCode,category,priority,title,description,location,reporter_email:reporterEmail,ward:$("ward").value.trim()||null,landmark:$("landmark").value.trim()||null,contact_phone:$("phone").value.trim()||null,image_urls:uploaded};
      // Avoid SELECT/RETURNING: public complaint rows are intentionally not readable through table SELECT RLS.
      const response=await fetch("/api/report",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});
      const result=await response.json().catch(()=>({}));
      if(!response.ok)throw new Error(result.error||"Could not submit the report.");
      notice(msg,result.warning?`Report saved (${referenceCode}), but Admin email delivery needs attention: ${result.warning}`:`Report submitted successfully. Admin email notification sent. Reference number: ${referenceCode}. Save it to track your report.`,result.warning?"warning":"success");form.reset();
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
      (status==="resolved"&&data.resolution_note?'<div class="staff-public-note"><span><i class="fa-solid fa-circle-check me-2"></i>Resolution details</span><p class="mb-0">'+safe(data.resolution_note)+'</p></div>':'')+
      (status==="rejected"?'<p class="track-caution mb-0"><i class="fa-solid fa-circle-info me-2"></i>This report was marked as rejected. Review the staff update above for the available explanation.</p>':'')+'</section>';
    }catch(err){notice(out,err.message||"Unable to check the reference number.","danger");}
    finally{btn.disabled=false;btn.innerHTML='<i class="fa-solid fa-magnifying-glass me-2"></i>Track report';}
  });
}
function initVolunteer() {
  const form=$("volunteerForm");
  if(!form)return;
  const counter=$("volMessageCount");
  const interest=$("volMessage");
  const updateCounter=()=>{
    if(counter)counter.textContent=(interest?.value?.length||0)+" / 1000";
  };
  interest?.addEventListener("input",updateCounter);
  updateCounter();
  form.addEventListener("submit",async e=>{
    e.preventDefault();
    const msg=$("volunteerMessage");
    if(!requireDb(msg)||!form.reportValidity())return;
    const fullName=$("volName")?.value.trim()||"";
    const email=$("volEmail")?.value.trim().toLowerCase()||"";
    const phone=$("volPhone")?.value.trim()||"";
    const area=$("volArea")?.value.trim()||"";
    const message=interest?.value.trim()||"";
    if(fullName.length<2||fullName.length>120){notice(msg,"Enter a name between 2 and 120 characters.","warning");return;}
    if(email.length>254||!$("volEmail").checkValidity()){notice(msg,"Enter a valid email address (for example, name@example.com).","warning");return;}
    if(!/^[+0-9() .-]{7,20}$/.test(phone)){notice(msg,"Enter a valid contact number.","warning");return;}
    if(area.length>160||message.length>1000){notice(msg,"Please check the area and interest details.","warning");return;}
    const btn=form.querySelector('[type="submit"]');
    if(!btn){notice(msg,"Registration button is unavailable. Refresh the page and try again.","danger");return;}
    btn.disabled=true;
    const old=btn.innerHTML;
    btn.innerHTML='<i class="fa-solid fa-spinner fa-spin me-2"></i>Registering…';
    try{
      const {error}=await db.from("volunteers").insert({
        full_name:fullName,email,contact_phone:phone,area:area||null,message:message||null
      });
      if(error)throw error;
      notice(msg,"Thank you. Your volunteer interest has been registered.","success");
      form.reset();
      updateCounter();
    }catch(err){
      console.error("Volunteer registration failed:",err);
      notice(msg,err.message||"Registration failed. Please try again.","danger");
    }finally{
      btn.disabled=false;
      btn.innerHTML=old;
    }
  });
}
function initAdmin() {
  const form=$("staffAuthForm");
  if(!form)return;
  const msg=$("adminMessage");
  document.body.classList.add("admin-login-view");
  const emailInput=$("staffEmail");
  const passwordInput=$("staffPassword");
  const loginBtn=$("staffLoginBtn");
  let authorizationInFlight=null;
  let authorizedUserId=null;
  let loginAttempt=0;

  function showLoginState(isSigningIn) {
    if(loginBtn){
      loginBtn.disabled=isSigningIn;
      loginBtn.innerHTML=isSigningIn
        ? '<i class="fa-solid fa-spinner fa-spin me-2" aria-hidden="true"></i>Signing in…'
        : '<i class="fa-solid fa-lock me-2" aria-hidden="true"></i>Login securely';
      loginBtn.setAttribute("aria-busy",String(isSigningIn));
    }
    form.setAttribute("aria-busy",String(isSigningIn));
  }

  function showWorkspace(role) {
    // Switch visibility first, then remove the login layout class. This prevents
    // a frame where the login layout is removed while the login card is still visible.
    const loginCard=$("staffLoginCard");
    if(loginCard)loginCard.hidden=true;
    if($("adminNavLink"))$("adminNavLink").hidden=true;
    if(role==="admin"){
      if($("adminWorkspace"))$("adminWorkspace").hidden=false;
      if($("adminTopbar"))$("adminTopbar").hidden=false;
      if($("adminInvitePanel"))$("adminInvitePanel").hidden=false;
    }else{
      if($("staffDashboard"))$("staffDashboard").hidden=false;
    }
    document.body.classList.remove("admin-login-view");
  }

  async function authorizeStaff(session) {
    if(!session?.user?.id)return false;
    const userId=session.user.id;
    if(authorizedUserId===userId)return true;
    if(authorizationInFlight?.userId===userId)return authorizationInFlight.promise;
    if(authorizationInFlight){
      const pendingAuthorization=authorizationInFlight;
      try{await pendingAuthorization.promise;}catch{}
      if(authorizedUserId===userId)return true;
      if(authorizationInFlight)return false;
    }

    const promise=(async()=>{
      const {data:staff,error}=await db.from("staff_users").select("role").eq("user_id",userId).maybeSingle();
      if(error)throw error;
      if(!staff){
        await db.auth.signOut();
        notice(msg,"Account signed in, but staff access has not been approved. Ask the GOVINTEL administrator to authorize this account.","warning");
        return false;
      }
      const role=staff.role==="admin"?"admin":"staff";
      const onStaffPage=location.pathname.endsWith("/staff.html");
      if(role==="staff"&&!onStaffPage){location.replace("staff.html");return true;}
      if(role==="admin"&&onStaffPage){location.replace("admin.html");return true;}

      currentPortalRole=staff.role;
      authorizedUserId=userId;
      showWorkspace(role);
      notice(msg,role==="admin"?"Admin access verified. Reports are ready.":"Staff access verified. Welcome to your Staff Dashboard.","success");

      // Do not keep the login button or transition locked while dashboard data loads.
      // Data requests run independently after the authenticated workspace is visible.
      const tasks=role==="admin"
        ? [loadAdmin(),loadVolunteers(),loadFeedback()]
        : [loadAdmin()];
      Promise.allSettled(tasks).then(results=>{
        const failed=results.find(item=>item.status==="rejected");
        if(failed)console.error("Dashboard data loading failed:",failed.reason);
      });
      return true;
    })();
    authorizationInFlight={userId,promise};
    try{return await promise;}
    catch(err){
      authorizedUserId=null;
      currentPortalRole=null;
      await db.auth.signOut().catch(()=>{});
      notice(msg,err?.message||"Could not verify staff access. Please try again.","danger");
      return false;
    }finally{
      if(authorizationInFlight?.promise===promise)authorizationInFlight=null;
    }
  }

  form.addEventListener("submit",async e=>{
    e.preventDefault();
    if(loginBtn?.disabled)return;
    if(!requireDb(msg)||!form.reportValidity())return;
    const email=emailInput.value.trim().toLowerCase();
    const password=passwordInput.value;
    if(!email||password.length<6)return;
    const attempt=++loginAttempt;
    showLoginState(true);
    notice(msg,"Checking your account securely…","info");
    try{
      const {data,error}=await db.auth.signInWithPassword({email,password});
      if(error)throw error;
      const ok=await authorizeStaff(data.session);
      if(!ok&&attempt===loginAttempt&&msg?.textContent?.includes("Checking your account")) {
        notice(msg,"Sign-in could not be completed. Please try again.","warning");
      }
    }catch(err){
      if(attempt===loginAttempt)notice(msg,err?.message||"Email/password sign-in failed. Please try again.","danger");
    }finally{
      if(attempt===loginAttempt)showLoginState(false);
    }
  });

  $("logoutBtn")?.addEventListener("click",async()=>{
    loginAttempt++;
    showLoginState(false);
    if(db)await db.auth.signOut();
    authorizedUserId=null;
    currentPortalRole=null;
    emailInput.value="";
    passwordInput.value="";
    notice(msg,"Signed out. Login fields cleared.","info");
    if($("adminWorkspace"))$("adminWorkspace").hidden=true;
    if($("adminTopbar"))$("adminTopbar").hidden=true;
    if($("staffDashboard"))$("staffDashboard").hidden=true;
    document.body.classList.add("admin-login-view");
    if($("staffLoginCard"))$("staffLoginCard").hidden=false;
    if($("adminNavLink"))$("adminNavLink").hidden=false;
    if($("adminRows"))$("adminRows").innerHTML="<tr><td colspan='5'>Sign in to load reports.</td></tr>";
  });

  const inviteForm=$("adminInviteForm");
  inviteForm?.addEventListener("submit",async e=>{
    e.preventDefault();
    const out=$("adminInviteMessage"),button=$("addAdminBtn");
    const email=$("newAdminEmail")?.value.trim().toLowerCase();
    if(!email||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254){notice(out,"Enter a valid email address.","warning");return;}
    const {data:{session}}=await db.auth.getSession();
    if(!session?.access_token){notice(out,"Please sign in again before adding an Admin.","warning");return;}
    button.disabled=true;
    const old=button.innerHTML;
    button.innerHTML='<i class="fa-solid fa-spinner fa-spin me-2"></i>Adding…';
    try{
      const response=await fetch("/api/admin/invite",{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+session.access_token},body:JSON.stringify({email})});
      const result=await response.json().catch(()=>({}));
      if(!response.ok)throw new Error(result.error||"Could not add this Admin.");
      notice(out,result.invited?"Invitation sent. The user must open the email and finish account setup before signing in.":"Existing account has been granted Admin access. They can now sign in with their own email and password.","success");
      inviteForm.reset();
    }catch(err){notice(out,err.message||"Could not add this Admin.","danger");}
    finally{button.disabled=false;button.innerHTML=old;}
  });

  // Restore an existing session once. Supabase auth callbacks stay synchronous;
  // SIGNED_IN events are ignored here because the submit handler owns that flow.
  db?.auth.getSession().then(({data,error})=>{
    if(error)throw error;
    if(data?.session)authorizeStaff(data.session);
  }).catch(err=>{
    console.error("Admin session restore failed:",err);
    notice(msg,"Could not restore your session. Please sign in again.","warning");
  });
  db?.auth.onAuthStateChange(event=>{
    if(event!=="SIGNED_OUT")return;
    currentPortalRole=null;
    authorizedUserId=null;
    authorizationInFlight=null;
    if($("adminWorkspace"))$("adminWorkspace").hidden=true;
    if($("adminTopbar"))$("adminTopbar").hidden=true;
    if($("staffDashboard"))$("staffDashboard").hidden=true;
    document.body.classList.add("admin-login-view");
    if($("staffLoginCard"))$("staffLoginCard").hidden=false;
    if($("adminNavLink"))$("adminNavLink").hidden=false;
    if($("adminRows"))$("adminRows").innerHTML="<tr><td colspan='5'>Sign in to load reports.</td></tr>";
  });
}
async function loadVolunteers() {
  const body=$("volunteerRows");
  if(!body||!db||currentPortalRole!=="admin")return;
  body.innerHTML='<tr><td colspan="6">Loading volunteer registrations…</td></tr>';
  const {data,error}=await db.from("volunteers").select("id,full_name,email,contact_phone,area,message,created_at").order("created_at",{ascending:false}).limit(200);
  if(error){body.innerHTML='<tr><td colspan="6">'+safe(error.message)+'</td></tr>';return;}
  if(!data?.length){body.innerHTML='<tr><td colspan="6">No volunteer registrations yet.</td></tr>';return;}
  body.innerHTML=data.map(v=>{
    const phone=String(v.contact_phone||"").replace(/[^+0-9]/g,"");
    const email=String(v.email||"");
    return '<tr class="volunteer-row"><td><strong>'+safe(v.full_name)+'</strong></td><td>'+safe(email)+'</td><td>'+ (phone?'<a class="btn btn-sm btn-outline-primary" href="tel:'+safe(phone)+'"><i class="fa-solid fa-phone me-1"></i>'+safe(v.contact_phone)+'</a>':'Not provided')+'</td><td>'+safe(v.area||"Not provided")+'</td><td>'+safe(v.message||"—")+'</td><td>'+safe(new Date(v.created_at).toLocaleString())+'</td></tr>';
  }).join("");
}
async function loadFeedback() {
  const body=$("feedbackRows");
  if(!body||!db||currentPortalRole!=="admin")return;
  body.innerHTML="<tr><td colspan='5'>Loading feedback…</td></tr>";
  const {data,error}=await db.from("feedback").select("id,name,email,category,message,created_at").order("created_at",{ascending:false}).limit(200);
  if(error){body.innerHTML="<tr><td colspan='5'>"+safe(error.message)+"</td></tr>";return;}
  if(!data?.length){body.innerHTML="<tr><td colspan='5'>No feedback submitted yet.</td></tr>";return;}
  body.innerHTML=data.map(item=>"<tr><td>"+safe(item.name||"Anonymous")+"</td><td>"+safe(item.email||"Not provided")+"</td><td>"+safe(item.category)+"</td><td style='white-space:pre-wrap;min-width:240px'>"+safe(item.message)+"</td><td>"+safe(new Date(item.created_at).toLocaleString())+"</td></tr>").join("");
}
async function loadAdmin() {
  const body=$("adminRows");if(!body||!db)return;
  const {data:{session}}=await db.auth.getSession();
  if(!session){body.innerHTML="<tr><td colspan='5'>Please sign in.</td></tr>";return;}
  const {data,error}=await db.from("complaints").select("id,reference_code,title,category,priority,description,location,ward,landmark,contact_phone,reporter_email,status,staff_note,image_urls,resolution_note,resolution_image_urls,resolved_at,created_at,updated_at,staff_viewed_at,escalated_at").order("created_at",{ascending:false}).limit(100);
  if(error){body.innerHTML=`<tr><td colspan="5">${safe(error.message)}</td></tr>`;return;}
  if(!data?.length){body.innerHTML="<tr><td colspan='5'>No reports submitted yet.</td></tr>";return;}
  const rendered=await Promise.all(data.map(async r=>{
    let photos="",resolutionPhotos="";
    for(const path of (r.image_urls||[])){
      const {data:link}=await db.storage.from("complaint-images").createSignedUrl(path,3600);
      if(link?.signedUrl)photos+=`<a class="detail-photo" href="${safe(link.signedUrl)}" target="_blank" rel="noopener noreferrer"><i class="fa-regular fa-image me-1"></i>View report photo</a>`;
    }
    for(const path of (r.resolution_image_urls||[])){
      const {data:link}=await db.storage.from("complaint-images").createSignedUrl(path,3600);
      if(link?.signedUrl)resolutionPhotos+=`<a class="detail-photo" href="${safe(link.signedUrl)}" target="_blank" rel="noopener noreferrer"><i class="fa-solid fa-file-circle-check me-1"></i>View resolution proof</a>`;
    }
    const detailsId="detail-"+r.id;
    return `<tr class="complaint-row"><td><strong>${safe(r.reference_code)}</strong><small class="d-block text-secondary">${safe(new Date(r.created_at).toLocaleDateString())}</small></td><td><strong>${safe(r.title)}</strong><small class="d-block text-secondary">${safe(r.category)} · ${priorityBadge(r.priority)}</small></td><td>${safe(r.location)}</td><td><span class="status ${safe(r.status)}">${safe(r.status.replace("_"," "))}</span>${r.escalated_at?'<span class="badge bg-danger ms-1">Escalated</span>':r.staff_viewed_at?'<span class="badge bg-success ms-1">Officer viewed</span>':r.status==="submitted"?'<span class="badge bg-warning text-dark ms-1">Awaiting officer</span>':""}</td><td><button class="btn btn-sm btn-primary detail-toggle" type="button" data-id="${safe(r.id)}" data-target="${safe(detailsId)}"><i class="fa-solid fa-sliders me-1"></i>Details & update</button></td></tr>
    <tr class="detail-row" id="${safe(detailsId)}" hidden><td colspan="5"><div class="complaint-detail-panel">
      <div class="detail-heading"><div><span class="eyebrow">REPORT DETAILS</span><h3 class="h5 fw-bold mb-0">${safe(r.title)}</h3></div><span class="status ${safe(r.status)}">${safe(r.status.replace("_"," "))}</span></div>
      <p class="detail-description">${safe(r.description)}</p>
      <div class="detail-grid"><div><small>Category</small><b>${safe(r.category)}</b></div><div><small>Priority</small><b>${priorityBadge(r.priority)}</b></div><div><small>Location</small><b>${safe(r.location)}</b></div><div><small>Reporter email</small><b>${safe(r.reporter_email||"Not provided")}</b></div><div><small>Ward</small><b>${safe(r.ward||"Not provided")}</b></div><div><small>Landmark</small><b>${safe(r.landmark||"Not provided")}</b></div><div><small>Contact</small><b>${safe(r.contact_phone||"Not provided")}</b></div><div><small>Submitted</small><b>${safe(new Date(r.created_at).toLocaleString())}</b></div><div><small>Last updated</small><b>${safe(new Date(r.updated_at).toLocaleString())}</b></div><div><small>Normal Officer viewed</small><b>${r.staff_viewed_at?safe(new Date(r.staff_viewed_at).toLocaleString()):"Not yet viewed"}</b></div><div><small>Supreme Officer escalation</small><b>${r.escalated_at?safe(new Date(r.escalated_at).toLocaleString()):"Not escalated"}</b></div></div>
      ${photos?`<div class="detail-photos mt-3">${photos}</div>`:""}
      ${r.status==="resolved"?`<div class="staff-public-note mt-3"><strong>Resolution details</strong><p class="mb-2">${safe(r.resolution_note||"")}</p>${resolutionPhotos}</div>`:""}
      <div class="staff-update-box mt-3"><label class="form-label fw-semibold" for="note-${safe(r.id)}">Staff note / public update</label><div class="rejection-reason-wrap mt-3 p-3 rounded-3" id="reject-wrap-${safe(r.id)}" ${r.status!=="rejected"?"hidden":""} style="background:#fff3f1;border:1px solid #f0d2ce"><label class="form-label fw-semibold" for="reject-reason-${safe(r.id)}">Reason for rejection (required) *</label><textarea class="form-control" id="reject-reason-${safe(r.id)}" rows="3" maxlength="1500" placeholder="Explain clearly why this complaint is being rejected…">${r.status==="rejected"?safe(r.staff_note||""):""}</textarea><small class="field-hint">This explanation will be included in the email sent to the reporter.</small></div><textarea class="form-control staff-note" id="note-${safe(r.id)}" rows="3" maxlength="1000" placeholder="Write a clear update visible on the tracking page…">${safe(r.staff_note||"")}</textarea>${r.status!=="resolved"?`<div class="mt-3 p-3 rounded-3" style="background:#eef5f7"><label class="form-label fw-semibold" for="resolution-note-${safe(r.id)}">Resolution details (required to mark resolved)</label><textarea class="form-control" id="resolution-note-${safe(r.id)}" rows="3" maxlength="1500" placeholder="Describe the action taken to resolve this issue…">${safe(r.resolution_note||"")}</textarea><label class="form-label fw-semibold mt-3" for="resolution-photos-${safe(r.id)}">Resolution proof photos *</label><input class="form-control" id="resolution-photos-${safe(r.id)}" type="file" accept="image/jpeg,image/png,image/webp" multiple><small class="field-hint">Upload 1–3 JPG, PNG or WebP photos, 5 MB each.</small></div>`:""}<div class="d-flex flex-column flex-sm-row gap-2 mt-3 align-items-sm-end"><div class="flex-grow-1"><label class="form-label fw-semibold" for="status-${safe(r.id)}">Complaint status</label><select class="form-select status-select" id="status-${safe(r.id)}"><option value="submitted" ${r.status==="submitted"?"selected":""}>Submitted</option><option value="in_progress" ${r.status==="in_progress"?"selected":""}>In progress</option><option value="resolved" ${r.status==="resolved"?"selected":""}>Resolved</option><option value="rejected" ${r.status==="rejected"?"selected":""}>Rejected</option></select></div><button class="btn btn-primary save-complaint" type="button" data-id="${safe(r.id)}"><i class="fa-solid fa-floppy-disk me-2"></i>Save update</button></div></div>
    </div></td></tr>`;
  }));
  body.innerHTML=rendered.join("");
  body.querySelectorAll(".detail-toggle").forEach(btn=>btn.addEventListener("click",async()=>{
    const row=$(btn.dataset.target);if(!row)return;row.hidden=!row.hidden;
    btn.innerHTML=row.hidden?'<i class="fa-solid fa-sliders me-1"></i>Details & update':'<i class="fa-solid fa-chevron-up me-1"></i>Close details';
    if(!row.hidden&&currentPortalRole==="staff"){
      try{const {data:{session}}=await db.auth.getSession();if(session?.access_token)await fetch("/api/admin/view",{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+session.access_token},body:JSON.stringify({complaintId:btn.dataset.id})});}catch(e){console.warn("Could not record first officer review.",e);}
    }
  }));
  body.querySelectorAll(".status-select").forEach(select=>select.addEventListener("change",()=>{
    const id=select.id.replace("status-","");
    const wrap=$("reject-wrap-"+id);
    if(wrap)wrap.hidden=select.value!=="rejected";
  }));
  body.querySelectorAll(".save-complaint").forEach(btn=>btn.addEventListener("click",async()=>{
    const id=btn.dataset.id,status=$("status-"+id)?.value,note=$("note-"+id)?.value.trim()||null;
    if(!["submitted","in_progress","resolved","rejected"].includes(status)){notice($("adminMessage"),"Choose a valid status.","warning");return;}
    if(note&&note.length>1000){notice($("adminMessage"),"Staff note must be 1,000 characters or fewer.","warning");return;}
    const rejectionReason=$("reject-reason-"+id)?.value.trim()||"";
    if(status==="rejected"&&(rejectionReason.length<5||rejectionReason.length>1500)){notice($("adminMessage"),"Enter a clear rejection reason (5–1,500 characters).","warning");return;}
    btn.disabled=true;const old=btn.innerHTML;btn.innerHTML='<i class="fa-solid fa-spinner fa-spin me-2"></i>Saving…';
    try{
      if(status==="resolved"){
        const resolutionNote=$("resolution-note-"+id)?.value.trim()||"";
        const files=[...($("resolution-photos-"+id)?.files||[])];
        if(resolutionNote.length<5||resolutionNote.length>1500||files.length<1||files.length>3||files.some(x=>!["image/jpeg","image/png","image/webp"].includes(x.type)||x.size>5*1024*1024))throw new Error("Add resolution details and 1–3 JPG, PNG or WebP proof photos (5 MB each).");
        const proofPaths=await uploadImages(files);
        const {data:{session}}=await db.auth.getSession();
        const response=await fetch("/api/admin/resolve",{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+session.access_token},body:JSON.stringify({complaintId:id,staffNote:note,resolutionNote,resolutionImageUrls:proofPaths})});
        const result=await response.json().catch(()=>({}));
        if(!response.ok)throw new Error(result.error||"Could not complete the resolution.");
        notice($("adminMessage"),result.warning||"Complaint resolved. Email notifications sent to the reporter and all Admins.","success");
      }else if(status==="submitted"||status==="in_progress"||status==="rejected"){
        const {data:{session}}=await db.auth.getSession();
        const response=await fetch("/api/admin/status",{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+session.access_token},body:JSON.stringify({complaintId:id,status,staffNote:status==="rejected"?rejectionReason:note})});
        const result=await response.json().catch(()=>({}));
        if(!response.ok)throw new Error(result.error||"Could not save the status update.");
        notice($("adminMessage"),result.warning||"Status updated. Email notifications sent to the reporter and all Admins.","success");
      }else{
        const {error}=await db.from("complaints").update({status,staff_note:note}).eq("id",id);if(error)throw error;
        notice($("adminMessage"),"Complaint details and staff update saved.","success");
      }
      await loadAdmin();
    }catch(err){notice($("adminMessage"),err.message||"Could not save the complaint update.","danger");}
    finally{btn.disabled=false;btn.innerHTML=old;}
  }));
}

function initDashboard(){
  if(!$("dashboardRows"))return;
  loadDashboard();
}
async function loadDashboard(){
  const body=$("dashboardRows");if(!body)return;
  $("totalComplaints").textContent="—";
  $("pendingComplaints").textContent="—";
  $("progressComplaints").textContent="—";
  $("resolvedComplaints").textContent="—";
  body.innerHTML='<div class="recent-complaint-empty">Loading recent complaints…</div>';
  try{
    const response=await fetch("/api/recent-complaints",{headers:{"Accept":"application/json"},cache:"no-store"});
    const result=await response.json().catch(()=>({}));
    if(!response.ok)throw new Error(result.error||"Recent complaints could not be loaded.");
    const rows=Array.isArray(result.complaints)?result.complaints:[];
    if(!rows.length){body.innerHTML='<div class="recent-complaint-empty">No complaints have been submitted yet.</div>';return;}
    body.innerHTML=rows.map(item=>'<article class="recent-complaint-item"><div class="recent-complaint-copy"><h3>'+safe(item.title||"Complaint")+'</h3><p><i class="fa-solid fa-location-dot" aria-hidden="true"></i><span>'+safe(item.location||"Location not provided")+'</span></p></div></article>').join("");
  }catch(error){
    body.innerHTML='<div class="recent-complaint-empty">'+safe(error.message||"Recent complaints could not be loaded.")+'</div>';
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
