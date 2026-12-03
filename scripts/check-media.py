"""Verify sample codecs, durations and seams. Development only: needs ffmpeg / ffprobe."""
import json
import re
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / 'assets'

def probe(name):
    data = json.loads(subprocess.check_output(['ffprobe', '-v', 'error', '-show_streams',
                                             '-show_format', '-of', 'json', str(ASSETS/name)]))
    stream = next(s for s in data['streams'] if s['codec_type'] == 'video')
    assert stream['codec_name'] == 'h264', (name, 'codec')
    assert stream['pix_fmt'] == 'yuv420p', (name, 'pixel format')
    assert (stream['width'], stream['height']) == (1920, 1080), (name, 'resolution')
    assert stream['r_frame_rate'] == '24/1', (name, 'frame rate')
    assert not any(s['codec_type'] == 'audio' for s in data['streams']), (name, 'unexpected audio')
    return int(stream['nb_frames']), float(data['format']['duration'])

def similarity(first, frame_a, second, frame_b):
    graph = (f'[0:v]trim=start_frame={frame_a}:end_frame={frame_a+1},setpts=PTS-STARTPTS[a];'
             f'[1:v]trim=start_frame={frame_b}:end_frame={frame_b+1},setpts=PTS-STARTPTS[b];'
             '[a][b]ssim')
    result = subprocess.run(['ffmpeg', '-hide_banner', '-nostdin', '-i', str(ASSETS/first),
                             '-i', str(ASSETS/second), '-filter_complex', graph,
                             '-an', '-f', 'null', '-'], capture_output=True, text=True, check=True)
    score = float(re.findall(r'All:([\d.]+)', result.stderr)[-1])
    assert score > .97, (first, second, 'seam mismatch', score)
    return score

for i in range(1, 5):
    idle = f'idle-{i}.mp4'
    frames, seconds = probe(idle)
    assert frames == 192 and abs(seconds-8) < .02
    score = similarity(idle, 0, idle, 191)
    print(f'{idle}: 1080p H.264, 24 fps, 8 s, loop closure SSIM {score:.5f}')
    if i < 4:
        move = f'transition-{i}.mp4'
        frames, seconds = probe(move)
        assert frames == 48 and abs(seconds-2) < .02
        start = similarity(idle, 191, move, 0)
        end = similarity(move, 47, f'idle-{i+1}.mp4', 0)
        print(f'{move}: 2 s, outgoing seam {start:.5f}, incoming seam {end:.5f}')
print('All sample media checks passed. Browser playback still requires a hardware rehearsal.')
