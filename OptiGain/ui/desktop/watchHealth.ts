// Explicit, session-only authorization for one exported file. No directory
// scans, saved handles, remote requests, automatic writes or background service.
type Handle={getFile:()=>Promise<File>};
type Picker=()=>Promise<Handle[]>;
export function watchHealth(form:HTMLFormElement,field:HTMLInputElement,submit:HTMLButtonElement,discard:()=>void){
  const pick=(window as Window & {showOpenFilePicker?:Picker}).showOpenFilePicker;
  const button=form.querySelector<HTMLButtonElement>("[data-watch]")!;
  if(!pick)return;
  button.hidden=false;
  const status=form.querySelector<HTMLElement>("[data-watch-status]")!;
  const dialog=form.closest("dialog")!;
  let source:Handle|undefined,signature="",token=0,loading=false,dispatching=false;
  function stop(text=""){
    token++;source=undefined;signature="";loading=false;
    button.textContent="Vigilar un archivo de Salud";status.textContent=text;
    window.removeEventListener("focus",poll);clearInterval(timer);
  }
  let timer=0;
  async function poll(){
    if(!dialog.open){stop();return}
    if(!source||loading||field.disabled||document.hidden)return;
    const current=token;
    loading=true;
    try{
      const file=await source.getFile();
      if(current!==token||!dialog.open||field.disabled)return;
      if(!/\.(xml|zip)$/i.test(file.name))throw Error();
      const next=file.name+"|"+file.size+"|"+file.lastModified;
      if(next===signature)return;
      signature=next;
      const data=new DataTransfer();
      data.items.add(file);
      field.files=data.files;
      dispatching=true;
      field.dispatchEvent(new Event("change",{bubbles:true}));
      status.textContent="Vigilando "+file.name+" cada 30 s. Revisa las fuentes y confirma antes de guardar.";
    }catch{
      if(current===token){
        discard();submit.disabled=true;field.value="";
        stop("No se pudo leer el archivo. Vuelve a elegir el ZIP o XML.");
      }
    }finally{dispatching=false;if(current===token)loading=false}
  }
  button.onclick=async()=>{
    if(source){stop("Vigilancia detenida. La última vista previa sigue disponible.");return}
    const current=++token;
    try{
      const [handle]=await pick.call(window);
      if(current!==token||!dialog.open||!handle)return;
      source=handle;button.textContent="Detener vigilancia";
      window.addEventListener("focus",poll);timer=window.setInterval(poll,30000);
      await poll();
    }catch(e){if(current===token&&(e as Error).name!=="AbortError")stop("Usa el selector manual en este dispositivo.")}
  };
  field.addEventListener("change",()=>{if(!dispatching)stop()});
  dialog.addEventListener("close",()=>stop(),{once:true});
}
