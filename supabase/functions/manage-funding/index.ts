import {createClient} from "https://esm.sh/@supabase/supabase-js@2.89.0";
const cors={"Access-Control-Allow-Origin":Deno.env.get("ALLOWED_ORIGIN")??"https://thefind.kr","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"GET, POST, PATCH, OPTIONS"};
const json=(body:unknown,status=200)=>Response.json(body,{status,headers:cors});
const slug=(s:string)=>s.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9가-힣]+/g,"-").replace(/^-|-$/g,"").slice(0,64)||"investor";
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(!["GET","POST","PATCH"].includes(req.method))return json({error:"Method not allowed"},405);
 const url=Deno.env.get("SUPABASE_URL"),anon=Deno.env.get("SUPABASE_ANON_KEY"),service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 if(!url||!anon||!service)return json({error:"Function secrets are not configured"},500);
 const auth=req.headers.get("Authorization")??"",userClient=createClient(url,anon,{global:{headers:{Authorization:auth}}});
 const {data:{user},error:authError}=await userClient.auth.getUser();
 if(authError||!user||user.app_metadata?.role!=="admin")return json({error:"Admin access required"},403);
 const db=createClient(url,service);
 if(req.method==="GET"){
  const {data,error}=await db.from("funding_rounds").select("id,organization_id,round_type,announced_on,amount,currency,valuation_amount,valuation_currency,publication_status,verification_status,notes,organizations(name,name_ko,slug),lead_investor:investors!funding_rounds_lead_investor_id_fkey(id,name,name_ko),source:sources(id,url,source_name),funding_round_investors(investor_id,is_lead,investors(id,name,name_ko))").order("announced_on",{ascending:false}).limit(500);
  if(error)return json({error:error.message},500);
  return json({funding_rounds:data??[]});
 }
 let body:Record<string,unknown>;try{body=await req.json()}catch{return json({error:"Invalid JSON"},400)}
 if(req.method==="POST"){
  const organizationId=typeof body.organization_id==="string"?body.organization_id:"";
  const roundType=typeof body.round_type==="string"?body.round_type:"undisclosed";
  const sourceUrl=typeof body.source_url==="string"?body.source_url.trim():"";
  if(!organizationId)return json({error:"organization_id is required"},400);
  let canonical="";try{const parsed=new URL(sourceUrl);if(parsed.protocol!=="https:")throw new Error();canonical=parsed.toString()}catch{return json({error:"검증 가능한 HTTPS 출처 URL이 필요합니다."},400)}
  const {data:org,error:orgError}=await db.from("organizations").select("id,name").eq("id",organizationId).single();
  if(orgError||!org)return json({error:"기업을 찾을 수 없습니다."},404);
  const sourceName=typeof body.source_name==="string"&&body.source_name.trim()?body.source_name.trim():org.name+" 투자 유치 출처";
  const {data:source,error:sourceError}=await db.from("sources").insert({source_type:"funding_announcement",source_name:sourceName,url:canonical,domain:new URL(canonical).hostname.replace(/^www\./,""),publisher:sourceName,reliability_level:3,is_public:false,notes:"투자 라운드 검증을 위한 관리자 등록 출처."}).select("id").single();
  if(sourceError||!source)return json({error:sourceError?.message??"출처 등록 실패"},500);
  let investorId:string|null=null;
  const investorName=typeof body.investor_name==="string"?body.investor_name.trim():"";
  if(investorName){
   const {data:existing}=await db.from("investors").select("id").ilike("name",investorName).limit(1).maybeSingle();
   if(existing)investorId=existing.id;
   else{
    const investorType=["venture_capital","corporate_vc","accelerator","government","angel","other"].includes(String(body.investor_type))?String(body.investor_type):"other";
    const {data:investor,error}=await db.from("investors").insert({name:investorName,name_ko:investorName,slug:slug(investorName)+"-"+crypto.randomUUID().slice(0,8),investor_type:investorType,publication_status:"draft",verification_status:"unverified"}).select("id").single();
    if(error||!investor)return json({error:error?.message??"투자사 등록 실패"},500);
    investorId=investor.id;
   }
  }
  const amount=typeof body.amount==="number"&&body.amount>=0?body.amount:null;
  const valuation=typeof body.valuation_amount==="number"&&body.valuation_amount>=0?body.valuation_amount:null;
  const currency=typeof body.currency==="string"&&/^[A-Z]{3}$/.test(body.currency)?body.currency:"KRW";
  const valuationCurrency=typeof body.valuation_currency==="string"&&/^[A-Z]{3}$/.test(body.valuation_currency)?body.valuation_currency:currency;
  const {data:round,error}=await db.from("funding_rounds").insert({organization_id:organizationId,round_type:roundType,announced_on:typeof body.announced_on==="string"?body.announced_on:null,amount,currency,valuation_amount:valuation,valuation_currency:valuationCurrency,lead_investor_id:investorId,source_id:source.id,publication_status:"draft",verification_status:"unverified",notes:typeof body.notes==="string"?body.notes.trim()||null:null}).select("id,organization_id,round_type,publication_status,verification_status").single();
  if(error||!round)return json({error:error?.message??"투자 라운드 등록 실패"},500);
  if(investorId){const {error:linkError}=await db.from("funding_round_investors").insert({funding_round_id:round.id,investor_id:investorId,is_lead:true});if(linkError)return json({error:linkError.message,funding_round_id:round.id},500)}
  return json({ok:true,funding_round:round},201);
 }
 const id=typeof body.id==="string"?body.id:"",action=typeof body.action==="string"?body.action:"update";
 if(!id)return json({error:"id is required"},400);
 if(action==="update"){
  const patch:Record<string,unknown>={};
  for(const key of ["round_type","notes"])if(key in body)patch[key]=typeof body[key]==="string"?String(body[key]).trim()||null:null;
  if("announced_on" in body)patch.announced_on=typeof body.announced_on==="string"&&body.announced_on?body.announced_on:null;
  if(typeof body.amount==="number"&&body.amount>=0)patch.amount=body.amount;
  if(typeof body.valuation_amount==="number"&&body.valuation_amount>=0)patch.valuation_amount=body.valuation_amount;
  if(typeof body.currency==="string"&&/^[A-Z]{3}$/.test(body.currency))patch.currency=body.currency;
  if(typeof body.valuation_currency==="string"&&/^[A-Z]{3}$/.test(body.valuation_currency))patch.valuation_currency=body.valuation_currency;
  const {data,error}=await db.from("funding_rounds").update(patch).eq("id",id).select("id,round_type,announced_on,amount,currency,publication_status,verification_status").single();
  if(error)return json({error:error.message},400);
  return json({ok:true,funding_round:data});
 }
 if(action==="verify"){
  const {data:round,error:roundError}=await db.from("funding_rounds").select("id,source_id,lead_investor_id").eq("id",id).single();
  if(roundError||!round)return json({error:"투자 라운드를 찾을 수 없습니다."},404);
  const now=new Date().toISOString();
  const {error}=await db.from("funding_rounds").update({verification_status:"official_verified",updated_at:now}).eq("id",id);
  if(error)return json({error:error.message},500);
  if(round.source_id)await db.from("sources").update({is_public:true}).eq("id",round.source_id);
  if(round.lead_investor_id)await db.from("investors").update({publication_status:"published",verification_status:"official_verified",data_confidence:85,updated_at:now}).eq("id",round.lead_investor_id);
  return json({ok:true,verification_status:"official_verified"});
 }
 if(action==="publish"){
  const {data:round,error:roundError}=await db.from("funding_rounds").select("id,organization_id,verification_status").eq("id",id).single();
  if(roundError||!round)return json({error:"투자 라운드를 찾을 수 없습니다."},404);
  if(!["official_verified","cross_verified"].includes(round.verification_status))return json({error:"검증된 투자 라운드만 공개할 수 있습니다."},409);
  const {data:org}=await db.from("organizations").select("id,publication_status").eq("id",round.organization_id).single();
  if(org?.publication_status!=="published")return json({error:"기업 프로필이 공개된 후 투자 이력을 공개할 수 있습니다."},409);
  const {error}=await db.from("funding_rounds").update({publication_status:"published"}).eq("id",id);
  if(error)return json({error:error.message},500);
  return json({ok:true,publication_status:"published"});
 }
 if(action==="archive"){const {error}=await db.from("funding_rounds").update({publication_status:"archived"}).eq("id",id);if(error)return json({error:error.message},500);return json({ok:true,publication_status:"archived"});}
 return json({error:"Unsupported action"},400);
});