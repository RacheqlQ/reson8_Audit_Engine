const SESSION_KEY = "reson8.account.session.v1";
const ACCOUNT_EMAIL_KEY = "reson8.account.email.v1";
function rememberAccountEmail(email){const value=String(email||"").trim().toLowerCase();if(!value)return;try{localStorage.setItem(ACCOUNT_EMAIL_KEY,value);}catch{}}
function rememberedAccountEmail(){try{return localStorage.getItem(ACCOUNT_EMAIL_KEY)||"";}catch{return "";}}
const SESSION_MAX_AGE_MS = 24 * 60 * 60 * 1000;
let projectConfigPromise;
let refreshPromise;
let sessionExpiryTimer;
function readSession(){try{return JSON.parse(localStorage.getItem(SESSION_KEY)||"null");}catch{return null;}}
function scheduleSessionExpiry(startedAt){clearTimeout(sessionExpiryTimer);sessionExpiryTimer=setTimeout(()=>{const current=readSession();if(Number(current?.session_started_at)===startedAt){writeSession(null);announce(null);window.dispatchEvent(new CustomEvent("reson8:sessionexpired"));}},Math.max(0,startedAt+SESSION_MAX_AGE_MS-Date.now()));}
function writeSession(session,{preserveStart=false}={}){try{if(session?.access_token&&session?.refresh_token){rememberAccountEmail(session.user?.email||session.email);const existing=preserveStart?readSession():null;const startedAt=Number(existing?.session_started_at)||Date.now();localStorage.setItem(SESSION_KEY,JSON.stringify({...session,session_started_at:startedAt,expires_at:Date.now()+Number(session.expires_in||3600)*1000}));scheduleSessionExpiry(startedAt);}else{clearTimeout(sessionExpiryTimer);sessionExpiryTimer=null;localStorage.removeItem(SESSION_KEY);}}catch{}}
async function projectConfig(){if(!projectConfigPromise)projectConfigPromise=fetch("/v1/auth/config",{cache:"no-store"}).then(async r=>{const p=await r.json();if(!r.ok)throw new Error(p.message||"Account access is not configured.");return p;});return projectConfigPromise;}
function authErrorMessage(payload){
 const code=payload?.code||payload?.error_code||payload?.error;
 if(code==="email_address_not_authorized")return "Email confirmation is currently restricted by the project's default mail service. The owner must configure custom SMTP in Supabase before Gmail addresses can receive confirmation emails.";
 if(code==="over_email_send_rate_limit")return "The project's confirmation-email limit has been reached. Try again later or configure custom SMTP in Supabase.";
 if(code==="email_not_confirmed")return "This account exists but its email is not confirmed yet. Use Resend confirmation email below.";
 if(code==="invalid_credentials")return "The email or password was not accepted. If this account was already confirmed, use Forgot password to set a new password.";
 return payload?.msg||payload?.message||payload?.error_description||payload?.error||"Account request failed.";
}
async function authRequest(path,body,token){const cfg=await projectConfig();const headers={"Content-Type":"application/json",apikey:cfg.publishableKey};if(token)headers.Authorization="Bearer "+token;const response=await fetch(cfg.url.replace(/\/$/,"")+"/auth/v1/"+path,{method:"POST",headers,body:JSON.stringify(body)});const payload=await response.json().catch(()=>({}));if(!response.ok)throw new Error(authErrorMessage(payload));return payload;}
const ACCOUNT_APP_ORIGIN="https://reson8-audit-engine.onrender.com";
function confirmationRedirect(flow="confirm"){const url=new URL("/auth/callback",ACCOUNT_APP_ORIGIN);if(flow==="recovery")url.searchParams.set("flow","recovery");return url.toString();}
export function persistAccountSession(session){writeSession(session);announce(session);}
export async function getAccountAccessToken(){
 const session=readSession();if(!session?.access_token)return null;
 rememberAccountEmail(session.user?.email||session.email);
 if(!Number(session.session_started_at)){session.session_started_at=Date.now();writeSession(session,{preserveStart:true});}
 scheduleSessionExpiry(Number(session.session_started_at));
 if(Date.now()-Number(session.session_started_at)>=SESSION_MAX_AGE_MS){writeSession(null);announce(null);window.dispatchEvent(new CustomEvent("reson8:sessionexpired"));return null;}
 if(Number(session.expires_at||0)>Date.now()+60000)return session.access_token;
 if(!refreshPromise)refreshPromise=(async()=>{try{const refreshed=await authRequest("token?grant_type=refresh_token",{refresh_token:session.refresh_token});writeSession(refreshed,{preserveStart:true});return refreshed.access_token||null;}catch{writeSession(null);announce(null);return null;}})();
 try{return await refreshPromise;}finally{refreshPromise=null;}
}
window.addEventListener("storage",event=>{
 if(event.key!==SESSION_KEY)return;
 const session=readSession();
 if(!session?.access_token){clearTimeout(sessionExpiryTimer);sessionExpiryTimer=null;announce(null);window.dispatchEvent(new CustomEvent("reson8:sessionexpired"));return;}
 const startedAt=Number(session.session_started_at);
 if(!startedAt||Date.now()-startedAt>=SESSION_MAX_AGE_MS){writeSession(null);announce(null);window.dispatchEvent(new CustomEvent("reson8:sessionexpired"));return;}
 scheduleSessionExpiry(startedAt);
});
document.addEventListener("visibilitychange",()=>{
 if(document.visibilityState!=="visible")return;
 void getAccountAccessToken().then(token=>announce(token?readSession():null));
});

export async function reauthenticateAccount(password){
 const session=readSession(),email=session?.user?.email||session?.email||rememberedAccountEmail();
 if(!email)throw new Error("Sign in once on the standalone sign-in page on this device. After your account email is remembered, Audit History can be unlocked with your password alone.");
 if(typeof password!=="string"||!password)throw new Error("Enter your account password to unlock your audit reports.");
 const payload=await authRequest("token?grant_type=password",{email,password});
 if(!payload.access_token||!payload.refresh_token)throw new Error("The account password could not be verified.");
 writeSession(payload,{preserveStart:true});
 announce(payload);
 return true;
}
export async function accountFetch(url,options={}){
 const token=await getAccountAccessToken();if(!token)throw new Error("Your account session has expired. Please sign in again.");
 const headers=new Headers(options.headers||{});headers.set("Authorization","Bearer "+token);
 return fetch(url,{...options,headers,cache:options.cache||"no-store"});
}
export async function ensureAccountProfile(displayName = "") {
 const token=await getAccountAccessToken();
 if(!token)throw new Error("Sign in to create your account profile.");
 const response=await fetch("/v1/account/profile",{
  method:"POST",
  headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},
  body:JSON.stringify(displayName?{displayName}:{}),
  cache:"no-store",
 });
 const payload=await response.json().catch(()=>({}));
 if(!response.ok)throw new Error(payload.message||"Unable to create your account profile.");
 return payload.profile||null;
}


export async function signOutAccount(){
 const currentSession=readSession();
 const token=currentSession?.access_token||null;
 rememberAccountEmail(currentSession?.user?.email||currentSession?.email);
 writeSession(null);
 announce(null);
 if(token)void authRequest("logout",{},token).catch(()=>{});
}

export function initIntakeAccountControls(){
 const root=document.querySelector("#intakeAccountControls");
 if(!root)return;
 const signIn=root.querySelector("#intakeSignInLink"),signOut=root.querySelector("#intakeSignOut");
 async function refresh(){
  const token=await getAccountAccessToken();
  if(signIn)signIn.hidden=Boolean(token);
  if(signOut)signOut.hidden=!token;
 }
 signOut?.addEventListener("click",async()=>{
  signOut.disabled=true;
  await signOutAccount();
  window.location.assign("/login");
 });
 window.addEventListener("reson8:accountchange",()=>void refresh());
 window.addEventListener("reson8:sessionexpired",()=>void refresh());
 void refresh();
}

function announce(session){window.dispatchEvent(new CustomEvent("reson8:accountchange",{detail:{signedIn:Boolean(session?.access_token),email:session?.user?.email||session?.email||""}}));}
export function initAccountAccess(){
 const root=document.querySelector("#accountAccess");if(!root||!root.querySelector("#accountForm"))return;
 const form=root.querySelector("#accountForm"),displayName=root.querySelector("#accountDisplayName"),email=root.querySelector("#accountEmail"),password=root.querySelector("#accountPassword"),submit=root.querySelector("#accountSubmit"),message=root.querySelector("#accountMessage"),signedOut=root.querySelector("#accountSignedOut"),signedIn=root.querySelector("#accountSignedIn"),identity=root.querySelector("#accountIdentity"),signOut=root.querySelector("#accountSignOut"),resend=root.querySelector("#accountResend"),forgotPassword=root.querySelector("#accountForgotPassword");
 const modeButtons=[...root.querySelectorAll("[data-account-mode]")],claimForm=root.querySelector("#claimAuditForm"),claimId=root.querySelector("#claimAuditId"),claimKey=root.querySelector("#claimAuditKey"),claimMessage=root.querySelector("#claimAuditMessage");let mode="signin",pendingConfirmationEmail="";
 function showMessage(value){if(message)message.textContent=value;}
 function setMode(next){mode=next;if(displayName){displayName.hidden=mode!=="signup";const nameLabel=root.querySelector('label[for="accountDisplayName"]');if(nameLabel)nameLabel.hidden=mode!=="signup";}modeButtons.forEach(b=>{b.setAttribute("aria-pressed",String(b.dataset.accountMode===mode));});const heading=root.querySelector("#authHeading"),intro=root.querySelector("#authSub");if(heading)heading.textContent=mode==="signup"?"Create your Reson8 account":"Access Workstation";if(intro)intro.textContent=mode==="signup"?"Create an account to keep your audit library, reports, and workspace available when you return.":"Sign in to continue to your audit workspace and connected reports.";submit.textContent=mode==="signup"?"Create Reson8 Account":"Enter Reson8 Workstation";password.autocomplete=mode==="signup"?"new-password":"current-password";password.minLength=mode==="signup"?8:1;showMessage("");if(resend)resend.hidden=!pendingConfirmationEmail;if(forgotPassword)forgotPassword.hidden=mode!=="signin";}
 async function refreshView(){const token=await getAccountAccessToken();const session=readSession();signedOut.hidden=Boolean(token);signedIn.hidden=!token;if(token)identity.textContent=session?.user?.email||session?.email||"Signed in";announce(token?session:null);return true;}
 modeButtons.forEach(b=>b.addEventListener("click",()=>setMode(b.dataset.accountMode)));
 form?.addEventListener("submit",async event=>{event.preventDefault();const address=email.value.trim(),secret=password.value,name=displayName?.value.trim()||"";if(!address||!secret){showMessage("Enter your email and password.");return;}if(name.length>80){showMessage("Your display name must be 80 characters or fewer.");return;}if(mode==="signup"&&secret.length<8){showMessage("Use a password with at least 8 characters.");return;}submit.disabled=true;showMessage(mode==="signup"?"Creating your account…":"Signing in…");try{const payload=mode==="signup"?await authRequest("signup?redirect_to="+encodeURIComponent(confirmationRedirect()),{email:address,password:secret,data:name?{full_name:name}:{}}):await authRequest("token?grant_type=password",{email:address,password:secret});if(payload.access_token){writeSession(payload);pendingConfirmationEmail="";if(resend)resend.hidden=true;let profileReady=true;try{await ensureAccountProfile(name);}catch(error){profileReady=false;showMessage(error instanceof Error?error.message:"Unable to create your account profile.");}await refreshView();if(profileReady){showMessage(mode==="signup"?"Account created. You are signed in.":"You are signed in. Your audit library is syncing.");if(window.location.pathname==="/login"||window.location.pathname==="/login.html")window.location.assign("/");}}else if(mode==="signup"&&payload.user&&(payload.user.identities?.length??1)>0){pendingConfirmationEmail=address;setMode("signin");if(resend)resend.hidden=false;showMessage("Account created. Check your inbox for the confirmation link.");}else{pendingConfirmationEmail="";setMode("signin");if(resend)resend.hidden=true;showMessage("An account may already exist for this email. Try signing in. If the password is not accepted, choose Forgot password to reset it. If your email is not confirmed, sign-in will offer a new confirmation email.");}}catch(error){const messageText=error instanceof Error?error.message:"Unable to complete account request.";if(/email_not_confirmed|confirmation|already registered|user exists/i.test(messageText)){pendingConfirmationEmail=address;if(resend)resend.hidden=false;}showMessage(messageText);}finally{submit.disabled=false;}});
claimForm?.addEventListener("submit",async event=>{
 event.preventDefault();
 const jobId=claimId?.value.trim()||"",accessKey=claimKey?.value||"",token=await getAccountAccessToken(),button=claimForm.querySelector('button[type="submit"]');
 if(!token){if(claimMessage)claimMessage.textContent="Sign in before adding an older audit.";return;}
 if(!jobId||!accessKey.trim()){if(claimMessage)claimMessage.textContent="Enter the audit reference and its private key.";return;}
 if(button)button.disabled=true;
 if(claimMessage)claimMessage.textContent="Verifying the audit and adding it to your library…";
 try{
  const response=await fetch("/v1/account/claim",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},body:JSON.stringify({jobId,accessKey}),cache:"no-store"});
  const payload=await response.json().catch(()=>({}));
  if(!response.ok)throw new Error(payload.message||"This audit could not be added to your account.");
  if(claimId)claimId.value="";
  if(claimKey)claimKey.value="";
  if(claimMessage)claimMessage.textContent="Audit added to your account.";
  announce(readSession());
 }catch(error){if(claimMessage)claimMessage.textContent=error instanceof Error?error.message:"Unable to add this audit to your account.";}
 finally{if(button)button.disabled=false;}
});
forgotPassword?.addEventListener("click",async()=>{
 const address=email.value.trim();
 if(!address){showMessage("Enter your email address first.");email.focus();return;}
 forgotPassword.disabled=true;
 showMessage("Requesting a password reset email…");
 try{
  await authRequest("recover?redirect_to="+encodeURIComponent(confirmationRedirect("recovery")),{email:address});
  showMessage("If an account exists for this address, a password-reset email has been requested. Open the newest message and follow its link to choose a new password.");
 }catch(error){showMessage(error instanceof Error?error.message:"Unable to request a password reset email.");}
 finally{forgotPassword.disabled=false;}
});
resend?.addEventListener("click",async()=>{const address=pendingConfirmationEmail||email.value.trim();if(!address){showMessage("Enter your email address first.");return;}resend.disabled=true;showMessage("Requesting a new confirmation email…");try{await authRequest("resend?redirect_to="+encodeURIComponent(confirmationRedirect()),{type:"signup",email:address});pendingConfirmationEmail=address;showMessage("A new confirmation email has been requested. Check your inbox and spam folder.");}catch(error){showMessage(error instanceof Error?error.message:"Unable to resend the confirmation email.");}finally{resend.disabled=false;}});
 signOut?.addEventListener("click",async()=>{await signOutAccount();await refreshView();showMessage("You have signed out.");});
 window.addEventListener("reson8:sessionexpired",()=>{void refreshView();showMessage("Your 24-hour session has ended. Sign in again to continue.");});
 setMode("signin");refreshView();
}
initAccountAccess();
