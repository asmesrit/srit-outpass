// Direct database access with real sign-ins, as a browser could try it.
const AUTH="http://127.0.0.1:9299/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=x",DB="http://127.0.0.1:8288/v1/projects/demo-srit-outpass/databases/default/documents";
let bad=0;const ck=(n,c,i)=>{if(!c)bad++;console.log((c?"PASS ":"FAIL ")+n+(c?"":" ["+i+"]"))};
const tok=async e=>(await(await fetch(AUTH,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({email:e,password:"Outpass-Local-26",returnSecureToken:true})})).json()).idToken;
const call=async(t,m,p,b,q="")=>(await fetch(DB+p+q,{method:m,headers:{Authorization:"Bearer "+t,"content-type":"application/json"},body:b&&JSON.stringify(b)})).status;
const all=(await(await fetch(DB+"/outpasses?pageSize=100",{headers:{Authorization:"Bearer owner"}})).json()).documents;const by=r=>all.find(d=>d.fields.studentSnapshot.mapValue.fields.registerNumber.stringValue===r);const id=d=>"/outpasses/"+d.name.split("/").pop();
const leave=all.find(d=>d.fields.leaveForm),lid=id(leave),own=leave.fields.studentId.stringValue.slice(8).toLowerCase()+"@outpass.test";
const who={student:own,tutor:"tutor@outpass.test",ac:"ac1.cse@outpass.test",hod:"hod.cse@outpass.test",deputy:"deputy1@outpass.test",associate:"associatewarden@outpass.test",chief:"chiefwarden@outpass.test",admin:"admin@outpass.test",security:"security@outpass.test"};const T={};for(const k in who)T[k]=await tok(who[k]);
const body={fields:{status:{stringValue:"PENDING_SLOT"}}};
for(const k in who)ck(k+" can't change a request directly",(await call(T[k],"PATCH",lid,body,"?updateMask.fieldPaths=status"))===403,await call(T[k],"PATCH",lid,body,"?updateMask.fieldPaths=status"));
ck("student can't create one",(await call(T.student,"POST","/outpasses",body))===403);ck("student reads own",(await call(T.student,"GET",lid))===200);const other=await tok("test110@outpass.test");ck("another student can't read it",(await call(other,"GET",lid))===403);
ck("AC can't browse requests",(await call(T.ac,"GET",lid))===403);ck("HOD can't browse requests",(await call(T.hod,"GET",lid))===403);ck("chief can read",(await call(T.chief,"GET",lid))===200);
for(const k of["chief","hod","student"])ck(k+" can't change departments",(await call(T[k],"PATCH","/departments/cse",{fields:{hodUid:{stringValue:"x"}}},"?updateMask.fieldPaths=hodUid"))===403);
ck("student can't give themselves a role",(await call(T.student,"PATCH","/users/"+leave.fields.studentId.stringValue,{fields:{roles:{arrayValue:{values:[{stringValue:"admin"}]}}}},"?updateMask.fieldPaths=roles"))===403);
// longest possible form, for the PDF
const L=(n)=>"Longer words in this answer ".repeat(20).slice(0,n),f=structuredClone(leave.fields.leaveForm.mapValue.fields);for(const[k,n]of Object.entries({subjects:300,parentName:100,address:250,earlierLeave:100,emergencyName:100,transportToCity:60,transportToDestination:60}))f[k]={stringValue:L(n)};
const base={...leave.fields,leaveForm:{mapValue:{fields:f}},reason:{stringValue:L(500)},tutorRemarks:{stringValue:L(300)},deputyWardenRemarks:{stringValue:L(300)},status:{stringValue:"CANCELLED"},hodApproval:{mapValue:{fields:{by:{stringValue:"hodcse"},name:{stringValue:"Test HOD CSE"},at:{stringValue:new Date().toISOString()},decision:{stringValue:"approved"},signatureUrl:{stringValue:""}}}}};
const r=await fetch(DB+"/outpasses/longest",{method:"PATCH",headers:{Authorization:"Bearer owner","content-type":"application/json"},body:JSON.stringify({fields:base})});ck("long form saved",r.ok,r.status);
console.log(bad?bad+" failed":"all passed");
