# som da transição, sintetizado do zero e preso aos mesmos tempos do desenho (motor.js, transicao)
import numpy as np, wave, sys
from scipy.signal import butter, sosfilt, sosfiltfilt, fftconvolve
SR=48000;DUR=1.7;N=int(SR*DUR);T=np.arange(N)/SR;rng=np.random.default_rng(7)
def zero(): return np.zeros((N,2))
def bp(x,a,b,o=2): return sosfilt(butter(o,[a,b],'band',fs=SR,output='sos'),x,axis=0)
def lp(x,f,o=2): return sosfilt(butter(o,f,'low',fs=SR,output='sos'),x,axis=0)
def hp(x,f,o=2): return sosfilt(butter(o,f,'high',fs=SR,output='sos'),x,axis=0)
BANDAS=np.geomspace(140,11000,26);_r=[]
def ruidos():
    if not _r:
        for k in range(12): x=rng.standard_normal(N);_r.append(np.array([sosfiltfilt(butter(1,[f*.86,f*1.16],'band',fs=SR,output='sos'),x) for f in BANDAS]))
        for r in _r: r/=r.std(axis=1,keepdims=True)
    return _r
def ar(k,centro,larg,env,pan):
    # vento: ruído em 26 bandas; a banda forte segue a curva 'centro' (Hz), 'larg' em oitavas
    g=np.exp(-((np.log2(BANDAS)[:,None]-np.log2(centro)[None])/larg)**2);x=(ruidos()[k%12]*g).sum(0)/3.2*env;a=(np.clip(pan,-1,1)+1)*np.pi/4;return np.stack([x*np.cos(a),x*np.sin(a)],1)
def em(t0,sinal,g=1,pan=0):
    o=zero();i=int(t0*SR);s=sinal[:N-i];a=(pan+1)*np.pi/4;o[i:i+len(s)]=np.stack([s*np.cos(a),s*np.sin(a)],1)*g*1.2;return o
def queda(f0,f1,tau,d,dec): # tom que cai: corpo da batida
    t=np.arange(int(d*SR))/SR;f=f1+(f0-f1)*np.exp(-t/tau);return np.sin(2*np.pi*np.cumsum(f)/SR)*np.exp(-t/dec)*np.minimum(1,t/.0008)
def estalo(d,dec,a,b): 
    n=int(d*SR);t=np.arange(n)/SR;return bp(rng.standard_normal(n),a,b)*np.exp(-t/dec)
def sala(x,d,quanto,corte=5200):
    n=int(d*SR);t=np.arange(n)/SR;ir=lp(rng.standard_normal((n,2)),corte)*np.exp(-t/(d/5))[:,None];ir/=np.sqrt((ir**2).sum(0));y=np.stack([fftconvolve(x[:,c],ir[:,c])[:N] for c in (0,1)],1);return x+y*quanto
fx=lambda a,b:np.clip((T-a)/(b-a),0,1)
def A():
    m=zero()
    for i in range(6): # seis faixas entrando, uma de cada lado, freando
        t0=i*.035;x=fx(t0,t0+.36);e=1 if i%2 else -1;env=np.where((x>0)&(x<1),np.minimum(1,x/.10)*(1-x)**1.6,0);m+=ar(i,700+2600*(1-x)**1.5+i*90,.95,env*.20,e*(1-x)*1.0)
    for i in range(7): # letras caindo: carimbo por carimbo, a última é a mais forte
        t0=.38+i*.022;u=i==6;p=-.45+.15*i;m+=em(t0,queda(230+i*12,88,.012,.12,.035),.50,p);m+=em(t0,estalo(.03,.006,1400,6500),.62,p)
        if u: m+=em(t0,queda(170,46,.030,.55,.13),.95);m+=em(t0,estalo(.16,.030,260,2600),.85);m+=em(t0,estalo(.05,.007,2500,9000),.30)
    for i in range(7): t0=.84+i*.012;m+=em(t0,estalo(.02,.004,1800,5200),.16,-.45+.15*i) # letras somem
    for i in range(6): # faixas saindo, acelerando
        t0=.82+(5-i)*.035;x=fx(t0,t0+.38);e=1 if i%2 else -1;cauda=np.exp(-np.maximum(0,T-t0-.38)/.045);env=np.where(x<=0,0,x**1.7)*cauda;m+=ar(i+6,500+3300*x**1.3,.95,env*.15,-e*x*1.0)
    return sala(m,.42,.20)
def B():
    m=zero();x=fx(0,.42);dentro=T<.42;env=np.where(dentro,x**2.2,np.exp(-(T-.42)/.010))
    m+=ar(0,220+2800*x**2.4,1.0,env*.19,np.full(N,-.55));m+=ar(1,220+2800*x**2.4,1.0,env*.19,np.full(N,.55)) # as duas folhas da porta
    f=52+120*x**2;tom=np.tanh(2.2*np.sin(2*np.pi*np.cumsum(f)/SR));m+=np.repeat((lp(tom,520)*env*.26)[:,None],2,1)
    m+=em(.42,queda(150,40,.035,.7,.17),1.0);m+=em(.42,estalo(.2,.035,180,1500),.80);m+=em(.42,estalo(.04,.006,2200,8000),.28) # fechou
    t=np.arange(int(.6*SR))/SR
    for f,d,g,p in ((311,.16,.10,-.5),(523,.13,.08,.5),(829,.10,.05,-.3),(1297,.07,.035,.3)): m+=em(.42,np.sin(2*np.pi*f*t)*np.exp(-t/d)*np.minimum(1,t/.001),g,p)
    lig=np.zeros(N) # neon: cada par de letras pisca e pega, do meio para as pontas
    for k in range(4):
        s=.42+k*.025;j=((T>=s)&(T<s+.03))|(T>=s+.06);g=j*.25*(1-fx(.84,.92));lig+=g
        for z in (s,s+.06):
            for p in ((0,) if k==0 else (-.2*k,.2*k)): m+=em(z,estalo(.022,.005,3000,11000),.34,p)
    serra=2*((T*120)%1)-1;fio=bp(serra,900,5200)*.9+np.sin(2*np.pi*120*T)*.35;tremor=1+.35*np.sin(2*np.pi*31*T)*np.exp(-np.maximum(0,T-.42)*7);m+=np.repeat((fio*lig*tremor*.24)[:,None],2,1)
    brilho=np.where(T>.5,1-np.exp(-(T-.5)/.03),0)*np.exp(-np.maximum(0,T-.56)/.22)
    for f,g,p in ((440,.055,-.3),(659.3,.05,.3),(987.8,.04,-.6),(1318.5,.03,.6)): m+=em(0,np.sin(2*np.pi*f*T+f)*brilho,g,p) # a luz
    d=np.arange(int(.16*SR))/SR;m+=em(.84,np.sin(2*np.pi*np.cumsum(120+620*np.exp(-d/.03))/SR)*np.exp(-d/.04),.13) # apaga
    x=fx(.86,1.36);env=np.where(x<=0,0,x**2.0)*np.exp(-np.maximum(0,T-1.36)/.055);m+=ar(2,260+3600*x**1.8,1.0,env*.17,-x);m+=ar(3,260+3600*x**1.8,1.0,env*.17,x)
    m+=em(.86,queda(95,52,.03,.18,.05),.45) # destrava
    return sala(m,.55,.22,4200)
for n,f in (('A',A),('B',B)):
    m=hp(f(),32);m=np.tanh(m*1.15)/1.15;fim=np.clip((DUR-T)/.22,0,1)**1.5;m*=fim[:,None];m*=10**(-6/20)/np.abs(m).max();m[0]=0
    w=wave.open(f'som_{n}.wav','wb');w.setnchannels(2);w.setsampwidth(2);w.setframerate(SR);w.writeframes((m*32767).round().astype('<i2').tobytes());w.close()
    v=np.abs(m).max(1);e=np.array([np.sqrt((m[i:i+240]**2).mean()) for i in range(0,N-240,240)]);k=np.argsort(-e)[:1][0];r=lambda a,b:20*np.log10(np.sqrt((m[int(a*SR):int(b*SR)]**2).mean()));print(n,'entrada %.1f | batida %.1f | meio %.1f | saída %.1f dB'%(r(.05,.33),r(*((.50,.60) if n=='A' else (.42,.52))),r(.66,.82),r(1.05,1.35)),'| pico %.2f dBFS'%(20*np.log10(v.max())),'| trecho mais forte em %.3f s'%(k*240/SR),'| últimos 20 ms %.1f dBFS'%(20*np.log10(v[-960:].max()+1e-9)),'| L/R %.2f'%(np.abs(m[:,0]).mean()/np.abs(m[:,1]).mean()))
