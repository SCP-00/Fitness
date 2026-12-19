using System;
using System.IO;
using System.Reflection;
using System.Security.Cryptography;
using System.Windows.Forms;
using System.Text;

[assembly:AssemblyTitle("OptiGain · Instalación local")]
[assembly:AssemblyVersion("0.7.6.0")]
static class Setup {
 static readonly string Local=Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
 static readonly string Root=Path.Combine(Local,"Programs","OptiGain");
 static readonly string Store=Path.Combine(Local,"FreeBody");
 static readonly string PreviousRoot=Path.Combine(Local,"Programs","FreeBody");
 static readonly string StartMenu=Environment.GetFolderPath(Environment.SpecialFolder.Programs);
 static readonly string Desktop=Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory);
 static void DesktopLink(string folder,string root,bool remove){
  if(String.IsNullOrEmpty(folder)||!Directory.Exists(folder))return;
  string path=Path.Combine(folder,"OptiGain.lnk"),exe=Path.Combine(root,"OptiGain.exe");
  if(remove&&!File.Exists(path))return;
  dynamic shell=Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell"));
  dynamic link=shell.CreateShortcut(path);
  if(File.Exists(path)&&!String.Equals((string)link.TargetPath,exe,StringComparison.OrdinalIgnoreCase))return;
  if(remove){File.Delete(path);return;}
  link.TargetPath=exe;link.WorkingDirectory=root;link.IconLocation=exe+",0";link.Save();
 }
 static string Hash(string file){
  using(var hash=SHA256.Create())using(var input=File.OpenRead(file))
   return BitConverter.ToString(hash.ComputeHash(input)).Replace("-","");
 }
 static void CheckDirectory(string dir){
  Directory.CreateDirectory(dir);
  if((File.GetAttributes(dir)&FileAttributes.ReparsePoint)!=0)throw new IOException("Destino redirigido.");
 }
 static void Install(string dir,bool rollback){
  CheckDirectory(dir);
  var current=Path.Combine(dir,"OptiGain.exe");
  var old=Path.Combine(dir,"OptiGain.previous.exe");
  var next=Path.Combine(dir,Guid.NewGuid().ToString("N")+".tmp");
  var marker=Path.Combine(dir,"managed-v1");
  if(File.Exists(current)&&!File.Exists(marker))throw new IOException("La instalación existente no pertenece a este instalador.");
  try{
   if(rollback){
    if(!File.Exists(old)||!File.Exists(current))throw new IOException("No hay versión anterior.");
    File.Copy(old,next);
   }else{
    using(var input=Assembly.GetExecutingAssembly().GetManifestResourceStream("payload"))
    using(var output=new FileStream(next,FileMode.CreateNew,FileAccess.Write)){input.CopyTo(output);output.Flush(true);}
    if(Hash(next)!=Payload.Digest)throw new IOException("Paquete dañado.");
    if(File.Exists(current)&&Hash(current)==Payload.Digest)return;
   }
   if(!File.Exists(marker))File.WriteAllText(marker,"OptiGain");
   if(File.Exists(current))File.Replace(next,current,old);else File.Move(next,current);
  }finally{if(File.Exists(next))File.Delete(next);}
 }
 static void Remove(string dir){
  var marker=Path.Combine(dir,"managed-v1");
  if(!File.Exists(marker))throw new IOException("No hay instalación administrada.");
  CheckDirectory(dir);
  foreach(var name in new[]{"OptiGain.previous.exe","OptiGain.exe","managed-v1"})File.Delete(Path.Combine(dir,name));
 }
 static void ImportPrevious(string from,string to,string brand="FreeBody"){
  var marker=Path.Combine(from,"managed-v1");
  var source=Path.Combine(from,brand+".exe");
  var previous=Path.Combine(to,"OptiGain.previous.exe");
  if(!File.Exists(marker)||!File.Exists(source)||File.Exists(previous))return;
  CheckDirectory(from);
  if((File.GetAttributes(source)&FileAttributes.ReparsePoint)!=0||File.ReadAllText(marker)!=brand)return;
  var tmp=Path.Combine(to,Guid.NewGuid().ToString("N")+".tmp");
  try{File.Copy(source,tmp);if(Hash(source)!=Hash(tmp))throw new IOException("Copia anterior incompleta.");File.Move(tmp,previous);}
  finally{if(File.Exists(tmp))File.Delete(tmp);}
 }
 static void RetireLink(string folder,string previousRoot,string newRoot){
  if(String.IsNullOrEmpty(folder))return;
  var oldPath=Path.Combine(folder,"FreeBody.lnk");
  var newPath=Path.Combine(folder,"OptiGain.lnk");
  if(!File.Exists(oldPath)||!File.Exists(newPath))return;
  dynamic shell=Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell"));
  dynamic oldLink=shell.CreateShortcut(oldPath);
  dynamic newLink=shell.CreateShortcut(newPath);
  if(String.Equals((string)oldLink.TargetPath,Path.Combine(previousRoot,"FreeBody.exe"),StringComparison.OrdinalIgnoreCase)
     &&String.IsNullOrEmpty((string)oldLink.Arguments)
     &&String.Equals((string)newLink.TargetPath,Path.Combine(newRoot,"OptiGain.exe"),StringComparison.OrdinalIgnoreCase))File.Delete(oldPath);
 }
 static int Test(){
  var temp=Path.Combine(Path.GetTempPath(),"OptiGain-test-"+Guid.NewGuid().ToString("N"));
  var app=Path.Combine(temp,"OptiGain.exe");
  Install(temp,false);
  if(Hash(app)!=Payload.Digest)return 2;
  var prior=Path.Combine(temp,"prior");
  Directory.CreateDirectory(prior);
  File.WriteAllText(Path.Combine(prior,"FreeBody.exe"),"old");
  ImportPrevious(prior,temp);
  if(File.Exists(Path.Combine(temp,"OptiGain.previous.exe")))return 8;
  File.WriteAllText(Path.Combine(prior,"managed-v1"),"FreeBody");
  ImportPrevious(prior,temp);
  Install(temp,true);
  if(File.ReadAllText(app)!="old")return 9;
  Install(temp,true);
  if(Hash(app)!=Payload.Digest)return 10;
  dynamic shell=Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell"));
  string legacyPath=Path.Combine(temp,"FreeBody.lnk");
  dynamic legacy=shell.CreateShortcut(legacyPath);
  legacy.TargetPath=Path.Combine(prior,"FreeBody.exe");legacy.Save();
  DesktopLink(temp,temp,false);
  RetireLink(temp,temp,temp);
  if(!File.Exists(legacyPath))return 11;
  RetireLink(temp,prior,temp);
  if(File.Exists(legacyPath))return 12;
  File.Delete(Path.Combine(prior,"FreeBody.exe"));File.Delete(Path.Combine(prior,"managed-v1"));Directory.Delete(prior,false);
  File.WriteAllText(app,"previous");
  Install(temp,false);
  if(Hash(app)!=Payload.Digest)return 3;
  Install(temp,true);
  if(File.ReadAllText(app)!="previous")return 4;
  Install(temp,true);
  if(Hash(app)!=Payload.Digest)return 5;
  DesktopLink(temp,temp,false);
  if(!File.Exists(Path.Combine(temp,"OptiGain.lnk")))return 6;
  DesktopLink(temp,Path.Combine(temp,"different"),true);
  if(!File.Exists(Path.Combine(temp,"OptiGain.lnk")))return 7;
  DesktopLink(temp,temp,true);
  Remove(temp);Directory.Delete(temp,false);return 0;
 }
 static void Manage(string operation){
  CheckDirectory(Store);
  using(var lease=new FileStream(Path.Combine(Store,"active.lock"),FileMode.OpenOrCreate,FileAccess.ReadWrite,FileShare.None)){
   if(operation=="remove"){
    DesktopLink(Desktop,Root,true);
    Remove(Root);
    DesktopLink(StartMenu,Root,true);
    return;
   }
   var initial=!File.Exists(Path.Combine(Root,"OptiGain.exe"));
   Install(Root,operation=="back");
   if(initial){ImportPrevious(Path.Combine(Local,"Programs","Optigame"),Root,"Optigame");ImportPrevious(PreviousRoot,Root);}
   var source=Path.Combine(Application.StartupPath,"private");
   if(!Directory.Exists(Path.Combine(Store,"vault"))&&Directory.Exists(source)&&MessageBox.Show("¿Importar el perfil anterior desde "+source+" al abrir OptiGain? Se conservará el original.","Migrar historial",MessageBoxButtons.YesNo)==DialogResult.Yes)
    File.WriteAllText(Path.Combine(Store,"legacy-source.txt"),source,new UTF8Encoding(false));
   DesktopLink(StartMenu,Root,false);
   RetireLink(StartMenu,PreviousRoot,Root);
   try{DesktopLink(Desktop,Root,false);RetireLink(Desktop,PreviousRoot,Root);}catch(Exception){MessageBox.Show("No se pudo crear el acceso en el escritorio. Usa Inicio.","OptiGain");}
  }
 }
 [STAThread] static int Main(string[] args){
  if(args.Length==1&&args[0]=="--test"){try{return Test();}catch{return 1;}}
  Application.EnableVisualStyles();
  var form=new Form{Text="OptiGain 0.7.6 · Windows",Width=495,Height=305,StartPosition=FormStartPosition.CenterScreen,MaximizeBox=false,FormBorderStyle=FormBorderStyle.FixedDialog};
  form.Controls.Add(new Label{Left=22,Top=20,Width=440,Height=108,Text="OptiGain 0.7.6 · Piloto privado\r\n\r\nCierra OptiGain antes de continuar. Se instala solo para tu usuario y requiere WebView2. La actualización conserva la versión anterior. Desinstalar conserva tus datos en el perfil de Windows."});
  string[] labels={"Instalar o actualizar","Volver a la versión anterior","Desinstalar"};
  for(int i=0;i<3;i++){
   string op=new[]{"install","back","remove"}[i];
   var b=new Button{Text=labels[i],Left=22,Top=125+i*41,Width=430,Height=34};
   b.Click+=delegate{
    if(op!="install"&&MessageBox.Show("¿"+b.Text+"?","OptiGain",MessageBoxButtons.YesNo)!=DialogResult.Yes)return;
    try{Manage(op);MessageBox.Show(op=="remove"?"Aplicación retirada. Se conservan tus datos.":"Abre OptiGain desde Inicio.","OptiGain");form.Close();}
    catch(Exception e){MessageBox.Show(e.Message,"No se completó la operación");}
   };
   form.Controls.Add(b);
  }
  Application.Run(form);return 0;
 }
}
