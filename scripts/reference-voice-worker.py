"""Local zero-shot voice inference; never uploads reference or speech text."""
import os, sys, json, base64, io
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
SOURCE=Path(os.environ['KANSHAN_VOICE_SOURCE'])
sys.path[:0]=[str(SOURCE),str(SOURCE/'third_party'/'Matcha-TTS')]
def emit(value):print(json.dumps(value,ensure_ascii=False),flush=True)
try:
 import torch, soundfile as sf
 from cosyvoice.cli.cosyvoice import AutoModel
 model=AutoModel(model_dir=str(ROOT/'models/cosyvoice/CosyVoice-300M'),fp16=True)
 prompt=(ROOT/'vendor/voice-reference/prompt.txt').read_text(encoding='utf-8').strip()
 reference=str(ROOT/'vendor/voice-reference/reference.wav')
 model.add_zero_shot_spk(prompt,reference,'kanshan-reference')
 emit({'type':'ready','sampleRate':model.sample_rate,'device':'cuda' if torch.cuda.is_available() else 'cpu'})
except Exception as exc:
 emit({'type':'error','error':type(exc).__name__+': '+str(exc)})
 raise SystemExit(1)
for line in sys.stdin:
 try:
  item=json.loads(line)
  if item.get('type')!='synthesize':continue
  text=item['text']
  if not isinstance(text,str) or not text.strip() or len(text)>180:raise ValueError('Invalid speech length')
  chunks=[]
  for out in model.inference_zero_shot(text,'','',zero_shot_spk_id='kanshan-reference',stream=False):
   chunks.append(out['tts_speech'].detach().float().cpu())
  if not chunks:raise RuntimeError('No generated audio')
  audio=torch.cat(chunks,dim=1).squeeze().numpy()
  buffer=io.BytesIO();sf.write(buffer,audio,model.sample_rate,format='WAV',subtype='PCM_16')
  emit({'type':'audio','id':item['id'],'audio':base64.b64encode(buffer.getvalue()).decode()})
 except Exception as exc:emit({'type':'error','id':item.get('id'),'error':type(exc).__name__+': '+str(exc)})
