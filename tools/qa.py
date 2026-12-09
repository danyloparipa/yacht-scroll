#!/usr/bin/env python3
"""qa.py <video> [ratio]: flag frames whose change from the previous frame spikes
compared with the surrounding motion (pop-ins, cuts, swaps). Pure stdlib + ffmpeg."""
import subprocess, sys, statistics as st
W, H, G = 96, 54, 6            # analysis size, grid blocks per row/col
vid = sys.argv[1]; ratio = float(sys.argv[2]) if len(sys.argv) > 2 else 2.2
raw = subprocess.run(['ffmpeg','-loglevel','error','-i',vid,'-vf',f'scale={W}:{H},format=gray','-f','rawvideo','-'],capture_output=True).stdout
n = len(raw)//(W*H); fr = [raw[i*W*H:(i+1)*W*H] for i in range(n)]
bw, bh = W//G, H//G
def score(a, b):
    tot = 0; blocks = []
    for gy in range(G):
        for gx in range(G):
            s = 0
            for y in range(gy*bh, (gy+1)*bh):
                o = y*W
                for x in range(gx*bw, (gx+1)*bw):
                    s += abs(a[o+x]-b[o+x])
            blocks.append(s/(bw*bh)); tot += s
    return tot/(W*H), max(blocks)
d = [(0,0)] + [score(fr[i-1], fr[i]) for i in range(1, n)]
flags = []
for i in range(1, n):
    nb = [d[j] for j in range(max(1,i-8), min(n,i+9)) if abs(j-i) > 1]
    mg = st.median(x[0] for x in nb) + 0.6; mb = st.median(x[1] for x in nb) + 1.5
    r = max(d[i][0]/mg, d[i][1]/mb)
    if r >= ratio: flags.append((i+1, round(r,2), round(d[i][0],1), round(d[i][1],1)))
print(f'frames {n}, flagged {len(flags)}')
for f in flags: print('frame %d  spike x%.2f  global %.1f  block %.1f' % f)
