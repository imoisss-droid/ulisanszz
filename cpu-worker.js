let generator, TextStreamer, criterion, advanced=false;
function repeated(text){
 const tail=text.slice(-1000);
 return [...tail.matchAll(/([\p{L}]{1,12})\1{8,}/gu)].some(m=>m[0].length>=36)||[...tail.matchAll(/([^\r\n]{3,48})\1{3,}/g)].some(m=>m[0].length>=88&&/[\p{L}]/u.test(m[1]));
}
self.onmessage=async({data})=>{
 try{
  if(data.type==='load'){
   const hf=await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1');
   hf.env.allowLocalModels=false;hf.env.useBrowserCache=true;
   hf.env.backends.onnx.wasm.numThreads=1;
   TextStreamer=hf.TextStreamer;criterion=new hf.InterruptableStoppingCriteria();
   advanced=data.size==='advanced';
   generator=await hf.pipeline('text-generation',advanced?'onnx-community/Qwen2.5-1.5B-Instruct':'onnx-community/Qwen2.5-0.5B-Instruct',{
    device:'wasm',dtype:'q8',progress_callback:p=>{
      if(p.status==='progress'){self.postMessage({type:'progress',progress:(p.progress||0)/100,text:'Descargando '+(p.file||'modelo')});}
      else if(p.status==='initiate'){self.postMessage({type:'progress',progress:0,text:'Preparando '+(p.file||'modelo')});}
    }});
   self.postMessage({type:'ready'});
  }else if(data.type==='generate'){
   criterion.reset();
   const max=Math.min(advanced?440:300,Number(data.max)||440);let count=0,output="",loop=false;
   const streamer=new TextStreamer(generator.tokenizer,{skip_prompt:true,skip_special_tokens:true,token_callback_function:tokens=>count+=tokens.length,callback_function:text=>{if(loop)return;output+=text;self.postMessage({type:'token',text});if(repeated(output)){loop=true;criterion.interrupt();self.postMessage({type:'loop'});}}});
   await generator(data.messages,{max_new_tokens:max,do_sample:!!data.attempt,...(data.attempt?{temperature:.6,top_p:.9}:{}),repetition_penalty:1.12,streamer,stopping_criteria:[criterion]});
   self.postMessage({type:'done',truncated:!loop&&count>=max});
  }else if(data.type==='stop'){criterion?.interrupt()}
 }catch(e){self.postMessage({type:'error',message:e?.message||'El dispositivo no pudo ejecutar el modelo'})}
};
