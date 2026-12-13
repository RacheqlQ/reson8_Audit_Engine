const SESSION_KEY = "reson8.account.session.v1";
let projectConfigPromise;
let refreshPromise;
function readSession(){try{return JSON.parse(localStorage.getItem(SESSION_KEY)||"null");}catch{return null;}}
function writeSession(session){try{if(session?.access_token&&session?.refresh_token){localStorage.setItem(SESSION_KEY,JSON.stringify({...session,expires_at:Date.now()+Number(session.expires_in||3600)*1000}));}else localStorage.removeItem(SESSION_KEY);}catch{}}
async function projectConfig(){if(!projectConfigPromise)projectConfigPromise=fetch("/v1/auth/config",{cache:"no-store"}).then(async r=>{const p=await r.json();if(!r.ok)throw new Error(p.message||"Account access is not configured.");return p;});return projectConfigPromise;}
async function authRequest(path,body,token){const cfg=await projectConfig();const headers={"Content-Type":"application/json",apikey:cfg.publishableKey};if(token)headers.Authorization="Bearer "+token;const response=await fetch(cfg.url.replace(/\/$/,"")+"/auth/v1/"+path,{method:"POST",headers,body:JSON.stringify(body)});const payload=await response.json().catch(()=>({}));if(!response.ok)throw new Error(payload.msg||payload.message||payload.error_description||payload.error||"Account request failed.");return payload;}
export async function getAccountAccessToken(){
 const session=readSession();if(!session?.access_token)return null;
 if(Number(session.expires_at||0)>Date.now()+60000)return session.access_token;
 if(!refreshPromise)refreshPromise=(async()=>{try{const refreshed=await authRequest("token?grant_type=refresh_token",{refresh_token:session.refresh_token});writeSession(refreshed);return refreshed.access_token||null;}catch{writeSession(null);return null;}})();
 try{return await refreshPromise;}finally{refreshPromise=null;}
}
export async function accountFetch(url,options={}){
 const token=await getAccountAccessToken();if(!token)throw new Error("Your account session has expired. Please sign in again.");
 const headers=new Headers(options.headers||{});headers.set("Authorization","Bearer "+token);
 return fetch(url,{...options,headers,cache:options.cache||"no-store"});
}
function announce(session){window.dispatchEvent(new CustomEvent("reson8:accountchange",{detail:{signedIn:Boolean(session?.access_token),email:session?.user?.email||session?.email||""}}));}
export function initAccountAccess(){
 const root=document.querySelector("#accountAccess");if(!root)return;
 const form=root.querySelector("#accountForm"),email=root.querySelector("#accountEmail"),password=root.querySelector("#accountPassword"),submit=root.querySelector("#accountSubmit"),message=root.querySelector("#accountMessage"),signedOut=root.querySelector("#accountSignedOut"),signedIn=root.querySelector("#accountSignedIn"),identity=root.querySelector("#accountIdentity"),signOut=root.querySelector("#accountSignOut");
 const modeButtons=[...root.querySelectorAll("[data-account-mode]")];let mode="signup";
 function showMessage(value){if(message)message.textContent=value;}
 function setMode(next){mode=next;modeButtons.forEach(b=>{b.setAttribute("aria-pressed",String(b.dataset.accountMode===mode));});submit.textContent=mode==="signup"?"Create account":"Sign in";password.autocomplete=mode==="signup"?"new-password":"current-password";password.minLength=mode==="signup"?8:1;showMessage("");}
 async function refreshView(){const token=await getAccountAccessToken();const session=readSession();signedOut.hidden=Boolean(token);signedIn.hidden=!token;if(token){identity.textContent=session?.user?.email||session?.email||"Signed in";}announce(token?session:null);}
 modeButtons.forEach(b=>b.addEventListener("click",()=>setMode(b.dataset.accountMode)));
 form?.addEventListener("submit",async event=>{event.preventDefault();const address=email.value.trim(),secret=password.value;if(!address||!secret){showMessage("Enter your email and password.");return;}if(mode==="signup"&&secret.length<8){showMessage("Use a password with at least 8 characters.");return;}submit.disabled=true;showMessage(mode==="signup"?"Creating your account…":"Signing in…");try{const payload=mode==="signup"?await authRequest("signup",{email:address,password:secret}):await authRequest("token?grant_type=password",{email:address,password:secret});if(payload.access_token){writeSession(payload);await refreshView();showMessage(mode==="signup"?"Account created. You are signed in.":"You are signed in. Your audit library is syncing.");}else{showMessage("Account created. Check your email for the confirmation link, then return here to sign in.");setMode("signin");}}catch(error){showMessage(error instanceof Error?error.message:"Unable to complete account request.");}finally{submit.disabled=false;}});
 signOut?.addEventListener("click",async()=>{try{const token=await getAccountAccessToken();if(token)await authRequest("logout",{},token);}catch{}writeSession(null);await refreshView();showMessage("You have signed out.");});
 setMode("signup");refreshView();
}
initAccountAccess();
