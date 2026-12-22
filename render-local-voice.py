"""Render fixed Field Studio scripts offline. This is a build tool, never shipped to phones.

Run through render-guides.mjs with an existing model directory containing
kokoro.onnx (model_quantized.onnx), tokenizer.json and hm_omega.bin
from onnx-community/Kokoro-82M-v1.0-ONNX. Requires numpy, onnxruntime,
piper-tts for local phonemization, and ffmpeg. No document or network access.
Use --english-only --force to refresh English after changing the voice or pace.
"""
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import wave

import numpy as np
import onnxruntime as ort
from piper.phonemize_espeak import EspeakPhonemizer


MODELS = Path(sys.argv[1])
OUTPUT = Path('voice')
OUTPUT.mkdir(exist_ok=True)
VOICES = {'hi': ('hm_omega', 'hi', 1.065), 'en': ('hm_omega', 'en', 0.91)}
VOCAB = json.loads((MODELS / 'tokenizer.json').read_text())['model']['vocab']
PHONEMIZER = EspeakPhonemizer()


def phonemes(text, language):
    # Spell the brand and abbreviations for speech without changing labels.
    for word, spoken in [('SUNROOOF', 'sunroof'), ('PDF', 'P D F'),
                         ('एसी', 'ए सी'), ('सनरूफ', 'सन रूफ़'), ('फ्रेम', 'फ़्रेम'),
                         ('कैड', 'सी ए डी'), ('पीडीएफ', 'पी डी एफ़'), ('फर्श', 'फ़र्श'), ('।', '.')]:
        text = text.replace(word, spoken)
    seq = ' '.join(''.join(a) for a in PHONEMIZER.phonemize(language, text))
    seq = seq.replace('tʃ', 'ʧ').replace('dʒ', 'ʤ')
    if language.startswith('en'):
        for key, value in [('ɬ', 'l'), ('ɹ̩', 'ɚ'), ('ɜːɹ', 'ɜɹ'), ('oʊ', 'O'),
                           ('əʊ', 'Q'), ('eɪ', 'A'), ('aɪ', 'I'), ('aʊ', 'W'), ('ɔɪ', 'Y')]:
            seq = seq.replace(key, value)
    if set(seq) - VOCAB.keys():
        raise ValueError('Check unsupported phonemes: ' + repr(set(seq) - VOCAB.keys()))
    return [VOCAB[c] for c in seq]


def render(model, text, lang, file):
    voice, language, speed = VOICES[lang]
    tokens = phonemes(text, language)
    styles = np.fromfile(MODELS / (voice + '.bin'), dtype=np.float32).reshape(-1, 256)
    samples = model.run(None, {
        'input_ids': np.array([[0, *tokens, 0]], dtype=np.int64),
        'style': styles[len(tokens)][None, :],
        'speed': np.array([speed], dtype=np.float32),
    })[0].flatten()
    active = np.flatnonzero(np.abs(samples) > .003)
    if not active.size or not np.isfinite(samples).all() or samples.size < 24000:
        raise ValueError('Invalid recording for ' + str(file))
    samples = np.pad(samples[max(0, active[0]-2000):active[-1]+4900], (800, 2000))
    with tempfile.TemporaryDirectory(dir=OUTPUT) as tmp:
        source, encoded = Path(tmp) / 'voice.wav', Path(tmp) / 'voice.m4a'
        with wave.open(str(source), 'wb') as out:
            out.setparams((1, 2, 24000, 0, 'NONE', 'NONE'))
            out.writeframes(np.int16(np.clip(samples, -1, 1) * 32000).tobytes())
        filters = 'highpass=f=70,loudnorm=I=-16:TP=-3.5:LRA=7'
        # Leave headroom for the transient in the English intro after AAC decoding.
        if file.stem == 'start-en':
            filters += ',volume=-1.5dB'
        subprocess.run([os.environ.get('FFMPEG', 'ffmpeg'), '-loglevel', 'error',
                        '-i', source, '-af', filters,
                        '-ar', '24000', '-c:a', 'aac', '-b:a', '64k', '-movflags', '+faststart',
                        encoded], check=True)
        encoded.replace(file)


def main():
    session = None
    english_only = '--english-only' in sys.argv
    for key, (_, en, hi) in json.load(sys.stdin).items():
        for lang, script in [('hi', hi), ('en', en)]:
            if english_only and lang != 'en':
                continue
            base = OUTPUT / (key + '-' + lang)
            clip, transcript = base.with_suffix('.m4a'), base.with_suffix('.txt')
            if (clip.exists() and transcript.exists() and transcript.read_text() == script
                    and '--force' not in sys.argv):
                continue
            if session is None:
                opts = ort.SessionOptions()
                opts.intra_op_num_threads = 1
                session = ort.InferenceSession(str(MODELS / 'kokoro.onnx'), opts,
                                              providers=['CPUExecutionProvider'])
            render(session, script, lang, clip)
            transcript.write_text(script)
            print(clip, flush=True)


if __name__ == '__main__':
    main()
