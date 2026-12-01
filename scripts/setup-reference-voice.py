"""Install the independent local voice runtime; references never leave this machine."""
import argparse, pathlib, subprocess, sys, venv
ROOT=pathlib.Path(__file__).resolve().parents[1]
parser=argparse.ArgumentParser()
parser.add_argument('--reference',required=True,help='Authorized local MP3/WAV recording')
parser.add_argument('--transcript',required=True,help='Exact words in the recording')
parser.add_argument('--cuda-wheel-dir',help='Optional folder containing verified PyTorch 2.6 CUDA 12.4 wheels')
args=parser.parse_args()
reference=pathlib.Path(args.reference).resolve()
if not reference.is_file():raise SystemExit('Reference audio not found')
if sys.platform!='win32' or sys.version_info[:2]!=(3,12):raise SystemExit('This installer targets Windows, Python 3.12 and an NVIDIA CUDA GPU.')
python=ROOT/'vendor/voice-env/Scripts/python.exe'
if not python.exists():venv.create(python.parents[1],with_pip=True)
source=ROOT/'vendor/CosyVoice'
if not (source/'cosyvoice/cli/cosyvoice.py').exists():
 subprocess.run(['git','clone','https://github.com/FunAudioLLM/CosyVoice.git',str(source)],check=True)
 subprocess.run(['git','checkout','074ca6dc9e80a2f424f1f74b48bdd7d3fea531cc'],cwd=source,check=True)
 subprocess.run(['git','submodule','update','--init','--recursive'],cwd=source,check=True)
def pip(*options):subprocess.run([str(python),'-m','pip',*options],cwd=ROOT,check=True)
if args.cuda_wheel_dir:
 pip('install','--no-deps','--no-index','--find-links',args.cuda_wheel_dir,'torch==2.6.0+cu124','torchaudio==2.6.0+cu124')
else:pip('install','torch==2.6.0','torchaudio==2.6.0','--index-url','https://download.pytorch.org/whl/cu124')
pip('install','-c',str(ROOT/'scripts/voice-runtime-lock.txt'),'-r',str(ROOT/'scripts/voice-requirements.txt'),'torch==2.6.0')
pip('install','--no-build-isolation','-c',str(ROOT/'scripts/voice-runtime-lock.txt'),'openai-whisper==20240930')
pip('check')
subprocess.run([sys.executable,str(ROOT/'scripts/download-reference-voice.py')],check=True)
target=ROOT/'vendor/voice-reference';target.mkdir(parents=True,exist_ok=True)
(target/'prompt.txt').write_text(args.transcript.strip(),encoding='utf-8')
code="import torch,torchaudio,sys; assert torch.cuda.is_available(),'CUDA GPU unavailable'; w,s=torchaudio.load(sys.argv[1],backend='soundfile'); w=w.mean(0,keepdim=True); w=torchaudio.functional.resample(w,s,22050); torchaudio.save(sys.argv[2],w,22050,backend='soundfile')"
subprocess.run([str(python),'-c',code,str(reference),str(target/'reference.wav')],check=True)
env=ROOT/'.env';lines=env.read_text(encoding='utf-8').splitlines() if env.exists() else []
values={'KANSHAN_VOICE_PYTHON':python.as_posix(),'KANSHAN_VOICE_SOURCE':source.as_posix()}
lines=[line for line in lines if line.split('=',1)[0] not in values]
env.write_text('\n'.join(lines+[k+'='+v for k,v in values.items()])+'\n',encoding='utf-8')
print('Local reference voice installed. Run npm run voice:verify, then restart the app.')
