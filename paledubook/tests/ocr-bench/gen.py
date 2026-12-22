import json, random, numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
random.seed(7); np.random.seed(7)
KO='/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc'; EN='/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf'
words=[('abandon','v.','버리다'),('benefit','n.','이익'),('compare','v.','비교하다'),('decline','v.','거절하다'),('evidence','n.','증거'),('flexible','a.','유연한'),('generate','v.','만들어 내다'),('hesitate','v.','망설이다'),('imply','v.','암시하다'),('journey','n.','여행'),('knowledge','n.','지식'),('landscape','n.','풍경'),('manage','v.','관리하다'),('neglect','v.','소홀히 하다'),('observe','v.','관찰하다'),('patient','a.','참을성 있는'),('quality','n.','질'),('require','v.','요구하다'),('resolve','v.','해결하다'),('sudden','a.','갑작스러운')]
probs=[('다음 빈칸에 알맞은 것은?','She has ____ to Paris twice.',['go','went','been','going','goes']),('다음 중 어법상 옳은 것은?','',['He don\'t like it.','She likes tea.','They is happy.','I am agree.','We was late.']),('밑줄 친 단어와 뜻이 가장 가까운 것은?','The movie was fascinating.',['boring','interesting','scary','long','short']),('빈칸에 들어갈 말로 알맞은 것은?','If it rains, we ____ at home.',['stay','stayed','will stay','staying','stays']),('다음 중 문장의 쓰임이 다른 것은?','',['I want to go.','It is time to sleep.','She has a plan to leave.','To read is fun.','He decided to stay.'])]
passage='Many students believe that studying late at night helps them learn more. However, research shows that sleep is essential for memory. During deep sleep, the brain organizes new information and stores it for the long term. Therefore, a good night of rest before an exam may be more useful than extra hours of study.'
def lines_vocab():
    return [f'{i+1}. {w} {p} {k}' for i,(w,p,k) in enumerate(words)]
def lines_probs():
    out=[]
    for i,(q,s,c) in enumerate(probs):
        out.append(f'{i+1}. {q}')
        if s: out.append(s)
        out.append('  '.join(f'{"①②③④⑤"[j]} {x}' for j,x in enumerate(c)))
    return out
def wrap(t,n=62):
    w=t.split(); l=''; out=[]
    for x in w:
        if len(l)+len(x)+1>n: out.append(l); l=x
        else: l=(l+' '+x).strip()
    out.append(l); return out
def render(lines,size,W=1240):
    H=int(len(lines)*size*1.9+120); im=Image.new('L',(W,H),255); d=ImageDraw.Draw(im); y=60
    ko=ImageFont.truetype(KO,size)
    for ln in lines: d.text((70,y),ln,font=ko,fill=20); y+=int(size*1.9)
    return im
def degrade(im,kind):
    a=np.array(im).astype(np.float32)
    h,w=a.shape
    if kind=='shadow':
        gx=np.linspace(0,1,w)[None,:]; gy=np.linspace(0,1,h)[:,None]; sh=1-0.55*np.clip(gx*0.9+gy*0.5-0.2,0,1); a=a*sh; a=a*0.92+8
    if kind=='noisy':
        a=a+np.random.normal(0,22,a.shape); im2=Image.fromarray(np.clip(a,0,255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.1)); a=np.array(im2).astype(np.float32)
    if kind=='lowres':
        im2=Image.fromarray(a.astype(np.uint8)).resize((w//2,h//2),Image.BILINEAR); return im2
    if kind=='yellow':
        a=a*0.82+30; a=a+np.random.normal(0,8,a.shape)
    return Image.fromarray(np.clip(a,0,255).astype(np.uint8))
pages={'vocab':lines_vocab(),'probs':lines_probs(),'read':wrap(passage)}
meta={}
for name,lines in pages.items():
    for size in (30,22):
        base=render(lines,size)
        for kind in ('clean','shadow','noisy','lowres','yellow'):
            fn=f'{name}-{size}-{kind}.png'; degrade(base,kind).save(fn); meta[fn]={'page':name,'text':'\n'.join(lines)}
json.dump(meta,open('truth.json','w'),ensure_ascii=False,indent=1); print(len(meta),'images')
