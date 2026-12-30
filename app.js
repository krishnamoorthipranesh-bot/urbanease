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
        <a class="nav-link" href="index.html">Home</a><a class="nav-link" href="report.html">Report Issue</a>
        <a class="nav-link" href="track.html">Track Complaint</a><a class="nav-link" href="volunteer.html">Volunteer</a><a class="nav-link" href="admin.html">Staff</a>
        <div class="dropdown nav-overflow"><button class="btn btn-outline-light overflow-trigger" type="button" data-bs-toggle="dropdown" aria-expanded="false" aria-label="More display options" title="More options"><i class="fa-solid fa-ellipsis"></i></button>
          <ul class="dropdown-menu dropdown-menu-end shadow"><li><h6 class="dropdown-header">Display options</h6></li>
            <li><button class="dropdown-item" type="button" id="tvModeToggle"><i class="fa-solid fa-tv me-2"></i>TV display mode</button></li>
            <li><button class="dropdown-item" type="button" id="themeToggle"><i class="fa-solid fa-palette me-2"></i>Red &amp; yellow theme</button></li>
            <li><button class="dropdown-item" type="button" id="fontToggle"><i class="fa-solid fa-text-height me-2"></i>Large text</button></li>
            <li><hr class="dropdown-divider"></li><li><button class="dropdown-item" type="button" id="resetDisplay"><i class="fa-solid fa-rotate-left me-2"></i>Reset display</button></li>
          </ul>
        </div>
      </div>
    </div></div></nav>`;
  const foot = $("footer");
  if (foot) foot.innerHTML = `<footer><div class="container text-center"><strong>UrbanEase</strong><p class="mb-0 small">Community reporting for better neighbourhoods. In an emergency, contact local emergency services.</p></div></footer>`;
  initDisplayControls();
}
function initDisplayControls() {
  const root = document.documentElement;
  const apply = () => {
    root.classList.toggle("tv-mode", localStorage.getItem("ue-tv") === "1");
    root.classList.toggle("warm-theme", localStorage.getItem("ue-theme") === "1");
    root.classList.toggle("large-text", localStorage.getItem("ue-font") === "1");
    const tv = $("tvModeToggle"), theme = $("themeToggle"), font = $("fontToggle");
    if (tv) tv.innerHTML = `<i class="fa-solid fa-tv me-2"></i>${root.classList.contains("tv-mode")?"Exit TV display mode":"TV display mode"}`;
    if (theme) theme.innerHTML = `<i class="fa-solid fa-palette me-2"></i>${root.classList.contains("warm-theme")?"Use standard theme":"Red &amp; yellow theme"}`;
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
    const btn=form.querySelector('[type="submit"]');btn.disabled=true;btn.textContent="Checking…";
    try{
      const {data,error}=await db.rpc("track_complaint",{p_reference_code:ref}).maybeSingle();
      if(error)throw error;
      if(!data){notice(out,"No complaint found for that reference number.","warning");return;}
      out.innerHTML=`<div class="card border-0 shadow-sm"><div class="card-body"><div class="d-flex justify-content-between flex-wrap gap-2"><h2 class="h5">${safe(data.title)}</h2><span class="status ${safe(data.status)}">${safe(data.status.replace("_"," "))}</span></div><p class="text-muted mb-1">${safe(data.reference_code)} · ${safe(data.category)}</p><p>${safe(data.description)}</p><p class="mb-1"><b>Location:</b> ${safe(data.location)}</p><p class="mb-1"><b>Submitted:</b> ${new Date(data.created_at).toLocaleString()}</p><p class="mb-0"><b>Last updated:</b> ${new Date(data.updated_at).toLocaleString()}</p>${data.staff_note?`<hr><b>Staff update:</b> ${safe(data.staff_note)} `:""}</div></div>`;
    }catch(err){notice(out,err.message||"Unable to check the reference number.","danger");}
    finally{btn.disabled=false;btn.textContent="Track";}
  });
}
function initVolunteer() {
  const form=$("volunteerForm");if(!form)return;
  form.addEventListener("submit",async e=>{
    e.preventDefault();const msg=$("volunteerMessage");if(!requireDb(msg)||!form.reportValidity())return;
    const btn=form.querySelector('[type="submit"]');btn.disabled=true;const old=btn.innerHTML;btn.textContent="Registering…";
    try{
      const {error}=await db.from("volunteers").insert({full_name:$("volName").value.trim(),email:$("volEmail").value.trim(),area:$("volArea").value.trim()||null,message:$("volMessage").value.trim()||null});
      if(error)throw error;notice(msg,"Thank you. Your volunteer interest has been registered.","success");form.reset();
    }catch(err){notice(msg,err.message||"Registration failed. Please try again.","danger");}
    finally{btn.disabled=false;btn.innerHTML=old;}
  });
}
function initAdmin() {
  const form=$("loginForm");if(!form)return;
  const msg=$("adminMessage");
  const googleBtn=$("googleStaffLogin");
  let checking=false;
  async function authorizeStaff(session) {
    if(!session?.user)return false;
    if(checking)return false;
    checking=true;
    try {
      const {data:staff,error}=await db.from("staff_users").select("user_id").eq("user_id",session.user.id).maybeSingle();
      if(error)throw error;
      if(!staff) {
        await db.auth.signOut();
        notice(msg,"Google account verified, but staff access has not been granted to this account. Contact the project owner.", "warning");
        return false;
      }
      notice(msg,"Google staff sign-in successful.", "success");
      await loadAdmin();
      return true;
    } catch(err) {
      await db.auth.signOut();
      notice(msg,err.message||"Could not verify staff access. Please try again.","danger");
      return false;
    } finally { checking=false; }
  }
  googleBtn?.addEventListener("click",async()=>{
    if(!requireDb(msg))return;
    googleBtn.disabled=true;
    const old=googleBtn.innerHTML;
    googleBtn.innerHTML='<i class="fa-solid fa-circle-notch fa-spin me-2"></i>Connecting to Google…';
    try {
      const redirectTo=new URL("admin.html",window.location.href).toString();
      const {error}=await db.auth.signInWithOAuth({provider:"google",options:{redirectTo,queryParams:{prompt:"select_account"}}});
      if(error)throw error;
    } catch(err) {
      notice(msg,err.message||"Google sign-in could not start. Check that Google OAuth is enabled in Supabase.","danger");
      googleBtn.disabled=false;googleBtn.innerHTML=old;
    }
  });
  form.addEventListener("submit",e=>e.preventDefault());
  $("logoutBtn")?.addEventListener("click",async()=>{
    if(db)await db.auth.signOut();
    notice(msg,"Signed out.");
    $("adminRows").innerHTML="<tr><td colspan='5'>Sign in to load reports.</td></tr>";
  });
  db?.auth.getSession().then(({data})=>{if(data?.session)authorizeStaff(data.session);});
  db?.auth.onAuthStateChange((event,session)=>{
    if(event==="SIGNED_IN"&&session)authorizeStaff(session);
    if(event==="SIGNED_OUT"&&$("adminRows"))$("adminRows").innerHTML="<tr><td colspan='5'>Sign in to load reports.</td></tr>";
  });
}
async function loadAdmin() {
  const body=$("adminRows");if(!body||!db)return;
  const {data:{session}}=await db.auth.getSession();if(!session){body.innerHTML="<tr><td colspan='5'>Please sign in.</td></tr>";return;}
  const {data,error}=await db.from("complaints").select("id,reference_code,title,category,location,status,image_urls").order("created_at",{ascending:false}).limit(100);
  if(error){body.innerHTML=`<tr><td colspan="5">${safe(error.message)}</td></tr>`;return;}
  if(!data?.length){body.innerHTML="<tr><td colspan='5'>No reports submitted yet.</td></tr>";return;}
  const rendered=await Promise.all(data.map(async r=>{let photos="";for(const path of (r.image_urls||[])){const {data:link}=await db.storage.from("complaint-images").createSignedUrl(path,3600);if(link?.signedUrl)photos+=`<a class="d-inline-block me-2 mt-1" href="${safe(link.signedUrl)}" target="_blank" rel="noopener noreferrer">View photo</a>`;}return `<tr><td>${safe(r.reference_code)}</td><td><b>${safe(r.title)}</b><br><small>${safe(r.category)}</small>${photos?`<div>${photos}</div>`:""}</td><td>${safe(r.location)}</td><td><span class="status ${safe(r.status)}">${safe(r.status.replace("_"," "))}</span></td><td><select class="form-select form-select-sm status-select" data-id="${safe(r.id)}" aria-label="Status for ${safe(r.reference_code)}"><option value="submitted" ${r.status==="submitted"?"selected":""}>Submitted</option><option value="in_progress" ${r.status==="in_progress"?"selected":""}>In progress</option><option value="resolved" ${r.status==="resolved"?"selected":""}>Resolved</option><option value="rejected" ${r.status==="rejected"?"selected":""}>Rejected</option></select><button class="btn btn-sm btn-primary mt-1 update-status" data-id="${safe(r.id)}">Save</button></td></tr>`;}));body.innerHTML=rendered.join("");
  body.querySelectorAll(".update-status").forEach(btn=>btn.addEventListener("click",async()=>{
    const id=btn.dataset.id,select=body.querySelector(`.status-select[data-id="${id}"]`);btn.disabled=true;
    try{const {error}=await db.from("complaints").update({status:select.value}).eq("id",id);if(error)throw error;notice($("adminMessage"),"Complaint status updated.","success");await loadAdmin();}
    catch(err){notice($("adminMessage"),err.message||"Status update failed.","danger");}
    finally{btn.disabled=false;}
  }));
}
document.addEventListener("DOMContentLoaded",()=>{setupShell();initReport();initTrack();initVolunteer();initAdmin();});
