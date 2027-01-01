let generator, TextStreamer, criterion, advanced=false;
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
   const max=advanced?440:300;let count=0;
   const streamer=new TextStreamer(generator.tokenizer,{skip_prompt:true,skip_special_tokens:true,token_callback_function:tokens=>count+=tokens.length,callback_function:text=>self.postMessage({type:'token',text})});
   await generator(data.messages,{max_new_tokens:max,do_sample:false,streamer,stopping_criteria:[criterion]});
   self.postMessage({type:'done',truncated:count>=max});
  }else if(data.type==='stop'){criterion?.interrupt()}
 }catch(e){self.postMessage({type:'error',message:e?.message||'El dispositivo no pudo ejecutar el modelo'})}
};
