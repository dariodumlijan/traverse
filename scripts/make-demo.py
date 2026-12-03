"""Rebuild the bundled, photo-based motion samples. Requires ffmpeg (development only)."""
from pathlib import Path
import subprocess

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / 'assets'
VIEWS = [(1.02, .38), (1.14, .55), (1.28, .32), (1.07, .7)]

def render(name, zoom, position, frames):
    vf = (f"scale=1920:1280:in_range=pc:out_range=tv,crop=1920:1080:0:100,"
          f"zoompan=z='{zoom}':x='(iw-iw/zoom)*({position})':"
          f"y='(ih-ih/zoom)/2':d={frames}:s=1920x1080:fps=24,format=yuv420p")
    subprocess.run(['ffmpeg', '-hide_banner', '-loglevel', 'error', '-y',
                    '-i', str(ASSETS/'alpine.jpg'), '-vf', vf, '-frames:v', str(frames),
                    '-an', '-c:v', 'libx264', '-preset', 'fast', '-crf', '25',
                    '-pix_fmt', 'yuv420p', '-color_range', 'tv', '-colorspace', 'bt709',
                    '-color_primaries', 'bt709', '-color_trc', 'bt709',
                    '-threads', '2', '-g', '48', '-movflags', '+faststart',
                    str(ASSETS/name)], check=True)

for i, (z, x) in enumerate(VIEWS):
    render(f'idle-{i+1}.mp4', f'{z}+0.006*(1-cos(2*PI*on/191))', x, 192)
    subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-y','-i',
                    str(ASSETS/f'idle-{i+1}.mp4'),'-frames:v','1',
                    str(ASSETS/f'poster-{i+1}.jpg')], check=True)
    if i < len(VIEWS)-1:
        nz, nx = VIEWS[i+1]
        ease = '(1-cos(PI*on/47))/2'
        render(f'transition-{i+1}.mp4', f'{z}+({nz-z})*{ease}',
               f'{x}+({nx-x})*{ease}', 48)
print('Created four 1080p H.264 loops and three matching camera movements.')
