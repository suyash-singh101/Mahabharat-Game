// Fraunhofer point response of an iris with nine slightly curved leaves.
// Unitless optical model, not a measured lens. Only a fraction of the high
// frequency tail is retained. The sky already contains the resolved disc.
// clang++ -O3 -std=c++17 -ffast-math akasha/diffraction.cpp -o work/akash/pupil-optics
// work/akash/pupil-optics | magick -size 768x768 -depth 8 rgb:- -strip assets/Akasha/Star.png
#include <cmath>
#include <cstdio>
#include <complex>
#include <array>
#include <vector>
#include <algorithm>
#include <random>
using namespace std;
using C=complex<float>;
constexpr float pi=3.14159265f;
constexpr int n=2048, s=768;
static C f[n*n];
static float power[n*n],spectral[s*s*3];
void fft(C* x){
 for(int i=1,j=0;i<n;i++){
  int m=n/2;
  for(;j>=m;m/=2)j-=m;
  j+=m;
  if(i<j)swap(x[i],x[j]);
 }
 for(int m=1;m<n;m*=2)for(int j=0;j<m;j++){
  C step=polar(1.f,-pi*j/m);
  for(int i=j;i<n;i+=2*m){
   C a=x[i],b=x[i+m]*step;
   x[i]=a+b;x[i+m]=a-b;
  }
 }
}
float sample(float x,float y){
 const int i=floor(x),j=floor(y);
 x-=i;y-=j;
 const float* q=power+((j+n)%n)*n;
 const float* r=power+((j+1+n)%n)*n;
 const int a=(i+n)%n,b=(i+1+n)%n;
 return (q[a]*(1-x)+q[b]*x)*(1-y)+(r[a]*(1-x)+r[b]*x)*y;
}
int main(){
 mt19937 gen(18288);
 auto rng=[&](){return uniform_real_distribution<float>(0,1)(gen);};
 // A dusted diaphragm. Vary the leaf angles, iris shape and phase slightly
 // from point symmetry. Resolve blade edges at fractional coverage.
 float blades[9],lengths[9];
 for(int i=0;i<9;i++){
  blades[i]=.041+2*pi*i/9+.017*(rng()-.5f);
  lengths[i]=439.f+rng()*4;
 }
 for(int y=-510;y<510;y++)for(int x=-510;x<510;x++){
   float t=1;
   for(int k=0;k<9;k++){
    const float a=blades[k],u=x*cos(a)+y*sin(a),v=x*sin(a)-y*cos(a);
    t=min(t,clamp(lengths[k]+.5f-u-v*v*.00031f,0.f,1.f));
   }
   float phase=.22f*sin(y*.035f+x*.028f)+.057f*sin(y*.007f-x*.081f);
   f[(n/2+y)*n+x+n/2]=polar(t*(1-.055f*rng()),phase);
 }
 for(int i=0;i<1241;i++){
   const float a=rng()*pi,ss=sin(a),cc=cos(a),sx=1.35f+powf(rng(),4)*8,sy=1.28f+rng();
   const int x=int(n/2-470+940*rng()),y=int(n/2-470+940*rng());
   const float density=.32f+rng()*.58f;
   for(int j=-12;j<=12;j++)for(int k=-12;k<=12;k++){
    float u=(j*ss+k*cc)/sx,v=(k*ss-j*cc)/sy;
    f[(y+j)*n+x+k]*=1-density*clamp(1.2f-1.17f*(u*u+v*v),0.f,1.f);
   }
 }
 for(int j=0;j<n;j++)fft(f+n*j);
 for(int i=0;i<n;i++){
  C row[n];
  for(int j=0;j<n;j++)row[j]=f[j*n+i];
  fft(row);
  for(int j=0;j<n;j++)power[j*n+i]=norm(row[j]);
 }
 const float norm0=power[0];
 for(auto& p:power)p/=norm0;
 // Coherent monochromatic PSFs add as incoherent energy across a spectrum.
 // The three channels represent overlapping sensor pass bands.
 for(int y=0;y<s;y++)for(int x=0;x<s;x++){
   float energy[3]={};
   float r=x-s*.5f+.5f,t=y-s*.5f+.5f;
   for(int j=0;j<43;j++){
    float nm=408+6.5f*j,k=554.f/nm;
    float flux=sample(r*k,t*k)*k*k;
    float means[]={617,550,477},widths[]={47,39,38};
    for(int m=0;m<3;m++){
      float z=(nm-means[m])/widths[m];
      energy[m]+=exp(-.5f*z*z)*flux/(widths[m]*.386f);
    }
   }
   for(int m=0;m<3;m++)spectral[(y*s+x)*3+m]=energy[m];
 }
 // A small disc, convolved with the image of the point emitter. Do not
 // use the zero-frequency lobe to illuminate the rest of the picture.
 vector<unsigned char> rgb(s*s*3);
 for(int y=0;y<s;y++)for(int x=0;x<s;x++){
  float d=hypotf(x-s*.5f+.5f,y-s*.5f+.5f);
  for(int m=0;m<3;m++){
   float sum=0;
   for(int j=-4;j<=4;j++)for(int i=-4;i<=4;i++){
    if(x+i<0||x+i>=s||y+j<0||y+j>=s)continue;
    sum+=spectral[((y+j)*s+x+i)*3+m]*clamp(13.5f-i*i-j*j,0.f,4.f)/145.f;
   }
   sum*=clamp(4.9f-4.95f*d/(s*.5f),0.f,1.f);
   float psf=log2(1.f+sum*2.e9f)/20.f;
   rgb[(y*s+x)*3+m]=roundf(255*clamp(psf,0.f,1.f));
  }
 }
 fwrite(rgb.data(),1,rgb.size(),stdout);
}
