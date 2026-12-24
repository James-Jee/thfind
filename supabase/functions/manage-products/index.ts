import { createClient } from "https://esm.sh/@supabase/supabase-js@2.89.0";
const cors = {"Access-Control-Allow-Origin":Deno.env.get("ALLOWED_ORIGIN")??"https://thefind.kr","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"GET, PATCH, OPTIONS"};
const json=(body:unknown,status=200)=>Response.json(body,{status,headers:cors});
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(!["GET","PATCH"].includes(req.method))return json({error:"Method not allowed"},405);
 const url=Deno.env.get("SUPABASE_URL"),anon=Deno.env.get("SUPABASE_ANON_KEY"),service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 if(!url||!anon||!service)return json({error:"Function secrets are not configured"},500);
 const auth=req.headers.get("Authorization")??"";
 const userClient=createClient(url,anon,{global:{headers:{Authorization:auth}}});
 const {data:{user},error:authError}=await userClient.auth.getUser();
 if(authError||!user||user.app_metadata?.role!=="admin")return json({error:"Admin access required"},403);
 const db=createClient(url,service);
 if(req.method==="GET"){
  const {data,error}=await db.from("products").select("id,name,name_ko,slug,tagline,description,official_url,product_type,pricing_type,publication_status,verification_status,data_confidence,last_verified_at,organization_id,organizations(name,name_ko),agents(id,name,name_ko,publication_status,verification_status,agent_category,autonomy_level,tool_use,browser_control,computer_use,long_term_memory,human_approval_required,multi_agent_support,execution_modes,supported_integrations,description),product_categories(category_id,categories(id,slug,name_ko))").order("updated_at",{ascending:false}).limit(500);
  if(error)return json({error:error.message},500);
  return json({products:data??[]});
 }
 let body:Record<string,unknown>;try{body=await req.json()}catch{return json({error:"Invalid JSON"},400)}
 const id=typeof body.id==="string"?body.id:"";
 const action=typeof body.action==="string"?body.action:"update";
 if(!id)return json({error:"id is required"},400);
 if(action==="update"){
  const patch:Record<string,unknown>={};
  for(const key of ["name","name_ko","tagline","description","official_url"])if(key in body)patch[key]=typeof body[key]==="string"?String(body[key]).trim()||null:null;
  if(typeof body.product_type==="string"&&["ai_product","ai_agent","model_api","developer_platform"].includes(body.product_type))patch.product_type=body.product_type;
  if(typeof body.pricing_type==="string")patch.pricing_type=body.pricing_type;
  const {data,error}=await db.from("products").update(patch).eq("id",id).select("id,name,slug,publication_status,verification_status").single();
  if(error)return json({error:error.message},400);
  if(Array.isArray(body.category_ids)&&body.category_ids.every((value)=>typeof value==="string")){
    const {error:deleteError}=await db.from("product_categories").delete().eq("product_id",id);
    if(deleteError)return json({error:deleteError.message},500);
    const uniqueIds=[...new Set(body.category_ids as string[])];
    if(uniqueIds.length){
      const {error:insertError}=await db.from("product_categories").insert(uniqueIds.map((category_id)=>({product_id:id,category_id})));
      if(insertError)return json({error:insertError.message},400);
    }
  }
  return json({ok:true,product:data});
  if(error)return json({error:error.message},400);
  return json({ok:true,product:data});
 }
 if(action==="update_agent"){
  const agentId=typeof body.agent_id==="string"?body.agent_id:"";
  if(!agentId)return json({error:"agent_id is required"},400);
  const patch:Record<string,unknown>={};
  for(const key of ["name","name_ko","agent_category","description"])if(key in body)patch[key]=typeof body[key]==="string"?String(body[key]).trim()||null:null;
  if(typeof body.autonomy_level==="string"&&["assistive","guided","semi_autonomous","autonomous","unknown"].includes(body.autonomy_level))patch.autonomy_level=body.autonomy_level;
  for(const key of ["tool_use","browser_control","computer_use","long_term_memory","human_approval_required","multi_agent_support"])if(typeof body[key]==="boolean"||body[key]===null)patch[key]=body[key];
  for(const key of ["execution_modes","supported_integrations"])if(Array.isArray(body[key])&&body[key].every((v)=>typeof v==="string"))patch[key]=body[key];
  const {data,error}=await db.from("agents").update(patch).eq("id",agentId).select("id,name,slug,autonomy_level").single();
  if(error)return json({error:error.message},400);
  return json({ok:true,agent:data});
 }
 if(action==="verify"){
  const {data:proof,error:proofError}=await db.from("evidence").select("id,source_id").eq("product_id",id).limit(1).maybeSingle();
  if(proofError||!proof)return json({error:"제품 근거 자료가 없습니다. 먼저 공식 출처를 등록해야 합니다."},409);
  const now=new Date().toISOString();
  const {error}=await db.from("evidence").update({verification_status:"official_verified",verified_at:now,is_public:true,reviewer_note:"관리자 검토를 통해 제품의 공식 명칭·운영 주체·공식 URL을 확인함."}).eq("id",proof.id);
  if(error)return json({error:error.message},500);
  await db.from("sources").update({is_public:true}).eq("id",proof.source_id);
  const {error:productError}=await db.from("products").update({verification_status:"official_verified",data_confidence:90,last_verified_at:now}).eq("id",id);
  if(productError)return json({error:productError.message},500);
  return json({ok:true,verification_status:"official_verified"});
 }
 if(action==="publish"){
  const {data:product,error:productError}=await db.from("products").select("id,verification_status").eq("id",id).single();
  if(productError||!product)return json({error:"제품을 찾을 수 없습니다."},404);
  if(!["official_verified","cross_verified"].includes(product.verification_status))return json({error:"검증 완료된 제품만 공개할 수 있습니다."},409);
  const {data:proof}=await db.from("evidence").select("id").eq("product_id",id).in("verification_status",["official_verified","cross_verified"]).limit(1);
  if(!proof?.length)return json({error:"검증된 근거가 없습니다."},409);
  const {error}=await db.from("products").update({publication_status:"published"}).eq("id",id);
  if(error)return json({error:error.message},500);
  await db.from("agents").update({publication_status:"published",verification_status:product.verification_status,data_confidence:90,last_verified_at:new Date().toISOString()}).eq("product_id",id);
  return json({ok:true,publication_status:"published"});
 }
 if(action==="archive"){
  const {error}=await db.from("products").update({publication_status:"archived"}).eq("id",id);
  if(error)return json({error:error.message},500);
  await db.from("agents").update({publication_status:"archived"}).eq("product_id",id);
  return json({ok:true,publication_status:"archived"});
 }
 return json({error:"Unsupported action"},400);
});