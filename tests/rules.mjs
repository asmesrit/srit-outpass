// Direct database access with real sign-ins, as a browser could try it.
const AUTH="http://127.0.0.1:9299/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=x",DB="http://127.0.0.1:8288/v1/projects/demo-srit-outpass/databases/default/documents";
let bad=0;const ck=(n,c,i)=>{if(!c)bad++;console.log((c?"PASS ":"FAIL ")+n+(c?"":" ["+i+"]"))};
const tok=async e=>(await(await fetch(AUTH,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({email:e,password:"Outpass-Local-26",returnSecureToken:true})})).json()).idToken;
const call=async(t,m,p,b,q="")=>(await fetch(DB+p+q,{method:m,headers:{Authorization:"Bearer "+t,"content-type":"application/json"},body:b&&JSON.stringify(b)})).status;
const all=(await(await fetch(DB+"/outpasses?pageSize=100",{headers:{Authorization:"Bearer owner"}})).json()).documents;const by=r=>all.find(d=>d.fields.studentSnapshot.mapValue.fields.registerNumber.stringValue===r);const id=d=>"/outpasses/"+d.name.split("/").pop();
const leave=all.find(d=>d.fields.leaveForm),lid=id(leave),own=leave.fields.studentId.stringValue.slice(8).toLowerCase()+"@outpass.test";
const who={student:own,tutor:"tutor@outpass.test",ac:"ac1.cse@outpass.test",hod:"hod.cse@outpass.test",deputy:"deputy1@outpass.test",associate:"associatewarden@outpass.test",chief:"chiefwarden@outpass.test",admin:"admin@outpass.test",security:"security@outpass.test"};const T={};for(const k in who)T[k]=await tok(who[k]);
// A stranger who registers with Firebase directly, without our login page.
const reg=await(await fetch(AUTH.replace("signInWithPassword","signUp"),{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({email:"stranger"+Date.now()+"@example.com",password:"Stranger-26",returnSecureToken:true})})).json();T.stranger=reg.idToken;
for(const k in T)if(!T[k])ck(k+" signed in",false,"no token");
// Nobody may read, list, change, add or delete anything, in any collection the app uses.
const uid=leave.fields.studentId.stringValue,NAMES=["users","usernames","personalEmails","hostels","departments","wardenAssignments","wardenLeaves","tutorAssignments","staffInvites","accessCodes","studentImports","config","outpasses","gateLogs","counters","signatures","backup","notifications"];
const f={fields:{status:{stringValue:"PENDING_SLOT"},role:{stringValue:"admin"}}};
for(const k in T){
  const open=[];const no=async(n,p)=>{const s=await p;if(s!==403)open.push(n+" "+s)};
  await Promise.all([...NAMES.flatMap(c=>[no("list "+c,call(T[k],"GET","/"+c)),no("add to "+c,call(T[k],"POST","/"+c,f)),no("delete in "+c,call(T[k],"DELETE","/"+c+"/none"))]),
    no("read a request",call(T[k],"GET",lid)),no("change a request",call(T[k],"PATCH",lid,f,"?updateMask.fieldPaths=status")),
    no("read a profile",call(T[k],"GET","/users/"+uid)),no("change room",call(T[k],"PATCH","/users/"+uid,{fields:{roomNo:{stringValue:"999"}}},"?updateMask.fieldPaths=roomNo")),
    no("read settings",call(T[k],"GET","/config/appSettings"))]);
  ck(k+" can't reach the database directly",!open.length,open.join(", "));
}
// longest possible form, for the PDF
const L=(n)=>"Longer words in this answer ".repeat(20).slice(0,n),form=structuredClone(leave.fields.leaveForm.mapValue.fields);for(const[k,n]of Object.entries({subjects:300,parentName:100,address:250,earlierLeave:100,emergencyName:100,transportToCity:60,transportToDestination:60}))form[k]={stringValue:L(n)};
const base={...leave.fields,leaveForm:{mapValue:{fields:form}},reason:{stringValue:L(500)},tutorRemarks:{stringValue:L(300)},deputyWardenRemarks:{stringValue:L(300)},status:{stringValue:"CANCELLED"},hodApproval:{mapValue:{fields:{by:{stringValue:"hodcse"},name:{stringValue:"Test HOD CSE"},at:{stringValue:new Date().toISOString()},decision:{stringValue:"approved"},signatureUrl:{stringValue:""}}}}};
const r=await fetch(DB+"/outpasses/longest",{method:"PATCH",headers:{Authorization:"Bearer owner","content-type":"application/json"},body:JSON.stringify({fields:base})});ck("long form saved",r.ok,r.status);
console.log(bad?bad+" failed":"all passed");
