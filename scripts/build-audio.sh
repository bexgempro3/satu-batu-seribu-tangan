#!/usr/bin/env bash
set -euo pipefail

mkdir -p audio/sfx
DUR=92
LEAD_IN_MS=1200

if [ ! -f audio/narration.wav ]; then
  echo "Error: audio/narration.wav not found!" >&2
  exit 1
fi

echo "Building VTT-locked 3-stem audio mix (Narration + Sidechain-Ducked Ambience + Foley) (${DUR}s)..."

# ---------------------------------------------------------------------------
# 1. AMBIENCE BEDS (crossfaded across all 6 VTT-locked acts with J/L overlaps)
#    Act 1: 0.0 - 17.6s   Act 2: 17.6 - 30.2s   Act 3: 30.2 - 45.4s
#    Act 4: 45.4 - 59.1s  Act 5: 59.1 - 71.75s  Act 6: 71.75 - 92.0s
# ---------------------------------------------------------------------------

# Act 1 (0.0 -> 18.2s): Cool resonant limestone quarry dawn ambience
ffmpeg -y -loglevel error \
  -f lavfi -i "anoisesrc=color=brown:duration=18.2:sample_rate=48000:seed=101" \
  -f lavfi -i "anoisesrc=color=pink:duration=18.2:sample_rate=48000:seed=102" \
  -filter_complex "
    [0:a]lowpass=f=240,volume=0.52[low];
    [1:a]bandpass=f=620:w=260,tremolo=f=0.14:d=0.35,volume=0.12[air];
    [low][air]amix=inputs=2:duration=first:normalize=0,
    equalizer=f=1200:t=q:w=1.2:g=-4,
    aecho=0.8:0.75:55|95:0.35|0.25,
    afade=t=in:st=0:d=0.6,afade=t=out:st=17.1:d=1.1[out]
  " -map "[out]" -ar 48000 -ac 2 audio/sfx/amb_quarry.wav

# Act 2 (17.1 -> 30.8s, dur 13.7s): Shimmering Nile water lapping + morning breeze
ffmpeg -y -loglevel error \
  -f lavfi -i "anoisesrc=color=pink:duration=13.7:sample_rate=48000:seed=201" \
  -f lavfi -i "anoisesrc=color=brown:duration=13.7:sample_rate=48000:seed=202" \
  -filter_complex "
    [0:a]bandpass=f=480:w=420,tremolo=f=0.34:d=0.52,volume=0.22[lap];
    [1:a]lowpass=f=300,tremolo=f=0.18:d=0.30,volume=0.45[flow];
    [lap][flow]amix=inputs=2:duration=first:normalize=0,
    equalizer=f=1200:t=q:w=1.2:g=-4,
    aecho=0.8:0.65:35|68:0.22|0.15,
    afade=t=in:st=0:d=0.9,afade=t=out:st=12.6:d=1.1[out]
  " -map "[out]" -ar 48000 -ac 2 audio/sfx/amb_nile.wav

# Act 3 (29.7 -> 46.0s, dur 16.3s): Dry scorching midday desert wind
ffmpeg -y -loglevel error \
  -f lavfi -i "anoisesrc=color=brown:duration=16.3:sample_rate=48000:seed=301" \
  -f lavfi -i "anoisesrc=color=pink:duration=16.3:sample_rate=48000:seed=302" \
  -filter_complex "
    [0:a]lowpass=f=190,volume=0.50[rumble];
    [1:a]bandpass=f=380:w=280,tremolo=f=0.21:d=0.45,volume=0.18[gust];
    [rumble][gust]amix=inputs=2:duration=first:normalize=0,
    equalizer=f=1200:t=q:w=1.2:g=-4,
    aecho=0.8:0.6:40|82:0.20|0.14,
    afade=t=in:st=0:d=0.9,afade=t=out:st=15.2:d=1.1[out]
  " -map "[out]" -ar 48000 -ac 2 audio/sfx/amb_desert.wav

# Act 4 (44.9 -> 59.7s, dur 14.8s): Expansive afternoon wind across rising pyramid
ffmpeg -y -loglevel error \
  -f lavfi -i "anoisesrc=color=brown:duration=14.8:sample_rate=48000:seed=401" \
  -f lavfi -i "anoisesrc=color=pink:duration=14.8:sample_rate=48000:seed=402" \
  -filter_complex "
    [0:a]lowpass=f=220,volume=0.46[base];
    [1:a]bandpass=f=540:w=340,tremolo=f=0.17:d=0.38,volume=0.18[wind];
    [base][wind]amix=inputs=2:duration=first:normalize=0,
    equalizer=f=1200:t=q:w=1.2:g=-4,
    aecho=0.8:0.7:65|115:0.28|0.20,
    afade=t=in:st=0:d=0.9,afade=t=out:st=13.7:d=1.1[out]
  " -map "[out]" -ar 48000 -ac 2 audio/sfx/amb_ramp.wav

# Act 5 (58.6 -> 72.3s, dur 13.7s): Intimate high-altitude breeze over upper terrace
ffmpeg -y -loglevel error \
  -f lavfi -i "anoisesrc=color=pink:duration=13.7:sample_rate=48000:seed=501" \
  -f lavfi -i "anoisesrc=color=brown:duration=13.7:sample_rate=48000:seed=502" \
  -filter_complex "
    [0:a]bandpass=f=700:w=300,tremolo=f=0.15:d=0.35,volume=0.13[high];
    [1:a]lowpass=f=180,volume=0.34[low];
    [high][low]amix=inputs=2:duration=first:normalize=0,
    equalizer=f=1200:t=q:w=1.2:g=-4,
    aecho=0.8:0.7:50|90:0.24|0.16,
    afade=t=in:st=0:d=0.9,afade=t=out:st=12.6:d=1.1[out]
  " -map "[out]" -ar 48000 -ac 2 audio/sfx/amb_terrace.wav

# Act 6 (71.2 -> 92.0s, dur 20.8s): Dusk desert breeze + warm reverent acoustic drone swell
ffmpeg -y -loglevel error \
  -f lavfi -i "anoisesrc=color=brown:duration=20.8:sample_rate=48000:seed=601" \
  -f lavfi -i "anoisesrc=color=pink:duration=20.8:sample_rate=48000:seed=602" \
  -f lavfi -i "aevalsrc=(0.40*sin(2*PI*73.42*t)+0.28*sin(2*PI*110.0*t+0.4*sin(2*PI*0.18*t))+0.20*sin(2*PI*146.83*t)+0.10*sin(2*PI*174.61*t+0.3*sin(2*PI*0.12*t))+0.08*sin(2*PI*220.0*t)):d=20.8:s=48000" \
  -filter_complex "
    [0:a]lowpass=f=220,volume=0.45[w1];
    [1:a]bandpass=f=480:w=280,tremolo=f=0.13:d=0.4,volume=0.14[w2];
    [2:a]lowpass=f=340,highpass=f=55,aecho=0.8:0.85:90|160:0.45|0.32,
         afade=t=in:st=1.0:d=5.5,afade=t=out:st=17.6:d=3.2,volume=0.28[drone];
    [w1][w2][drone]amix=inputs=3:duration=first:normalize=0,
    equalizer=f=1200:t=q:w=1.2:g=-4,
    afade=t=in:st=0:d=0.9,afade=t=out:st=19.4:d=1.4[out]
  " -map "[out]" -ar 48000 -ac 2 audio/sfx/amb_dusk.wav

# Combine all 6 location beds into one continuous 92s stereo ambience stem (ready for sidechain ducking!)
ffmpeg -y -loglevel error \
  -f lavfi -i "anullsrc=r=48000:cl=stereo:d=${DUR}" \
  -i audio/sfx/amb_quarry.wav \
  -i audio/sfx/amb_nile.wav \
  -i audio/sfx/amb_desert.wav \
  -i audio/sfx/amb_ramp.wav \
  -i audio/sfx/amb_terrace.wav \
  -i audio/sfx/amb_dusk.wav \
  -filter_complex "
    [1:a]adelay=0|0,volume=0.65[a1];
    [2:a]adelay=17100|17100,volume=0.68[a2];
    [3:a]adelay=29700|29700,volume=0.62[a3];
    [4:a]adelay=44900|44900,volume=0.60[a4];
    [5:a]adelay=58600|58600,volume=0.55[a5];
    [6:a]adelay=71200|71200,volume=0.85[a6];
    [0:a][a1][a2][a3][a4][a5][a6]amix=inputs=7:duration=first:normalize=0[out]
  " -map "[out]" -ar 48000 -ac 2 audio/sfx/stem_ambience.wav

# ---------------------------------------------------------------------------
# 2. VTT-LOCKED FOLEY & PHYSICAL SFX STEMS
# ---------------------------------------------------------------------------

ffmpeg -y -loglevel error \
  -f lavfi -i "aevalsrc=(0.55*sin(2*PI*(155+95*exp(-t/0.025))*t)*exp(-t/0.065)+0.32*sin(2*PI*840*t)*exp(-t/0.045)+0.20*sin(2*PI*1690*t)*exp(-t/0.028)+0.12*sin(2*PI*2520*t)*exp(-t/0.018)):d=0.9:s=48000" \
  -f lavfi -i "anoisesrc=color=pink:duration=0.45:sample_rate=48000:seed=701" \
  -filter_complex "
    [0:a]lowpass=f=2800,highpass=f=60[hit];
    [1:a]bandpass=f=1850:w=1400,afade=t=in:st=0:d=0.015,afade=t=out:st=0.06:d=0.35,adelay=45|45,volume=0.35[chips];
    [hit][chips]amix=inputs=2:duration=first:normalize=0,
    aecho=0.8:0.7:42|88:0.32|0.20,afade=t=in:st=0:d=0.003,afade=t=out:st=0.65:d=0.25[out]
  " -map "[out]" -ar 48000 -ac 2 audio/sfx/chisel_strike.wav

ffmpeg -y -loglevel error \
  -f lavfi -i "aevalsrc=(0.65*sin(2*PI*(130+110*exp(-t/0.03))*t)*exp(-t/0.09)+0.30*sin(2*PI*790*t)*exp(-t/0.05)+0.18*sin(2*PI*1580*t)*exp(-t/0.03)):d=1.35:s=48000" \
  -f lavfi -i "anoisesrc=color=pink:duration=1.1:sample_rate=48000:seed=702" \
  -filter_complex "
    [0:a]lowpass=f=2400[hit];
    [1:a]bandpass=f=1300:w=1200,tremolo=f=14:d=0.55,afade=t=in:st=0:d=0.02,afade=t=out:st=0.25:d=0.8,adelay=60|60,volume=0.45[rubble];
    [hit][rubble]amix=inputs=2:duration=first:normalize=0,
    aecho=0.8:0.75:55|105:0.35|0.22,afade=t=out:st=1.05:d=0.3[out]
  " -map "[out]" -ar 48000 -ac 2 audio/sfx/chisel_split.wav

ffmpeg -y -loglevel error \
  -f lavfi -i "anoisesrc=color=brown:duration=1.5:sample_rate=48000:seed=703" \
  -f lavfi -i "aevalsrc=0.35*sin(2*PI*(88+22*sin(2*PI*1.6*t))*t)*exp(-t/0.9):d=1.5:s=48000" \
  -filter_complex "
    [0:a]bandpass=f=290:w=220,tremolo=f=4.5:d=0.45,volume=0.65[wood];
    [1:a]lowpass=f=220,volume=0.35[strain];
    [wood][strain]amix=inputs=2:duration=first:normalize=0,
    aecho=0.8:0.65:40|75:0.25|0.15,afade=t=in:st=0:d=0.15,afade=t=out:st=1.1:d=0.4[out]
  " -map "[out]" -ar 48000 -ac 2 audio/sfx/lever_groan.wav

ffmpeg -y -loglevel error \
  -f lavfi -i "aevalsrc=0.85*sin(2*PI*(44+68*exp(-t/0.07))*t)*exp(-t/0.28):d=1.2:s=48000" \
  -f lavfi -i "anoisesrc=color=brown:duration=0.6:sample_rate=48000:seed=704" \
  -filter_complex "
    [0:a]lowpass=f=180[thud];
    [1:a]bandpass=f=340:w=260,afade=t=in:st=0:d=0.01,afade=t=out:st=0.12:d=0.45,volume=0.55[grit];
    [thud][grit]amix=inputs=2:duration=first:normalize=0,
    aecho=0.8:0.7:50|95:0.32|0.20,afade=t=in:st=0:d=0.005,afade=t=out:st=0.85:d=0.35[out]
  " -map "[out]" -ar 48000 -ac 2 audio/sfx/stone_thud.wav

ffmpeg -y -loglevel error \
  -f lavfi -i "anoisesrc=color=pink:duration=0.75:sample_rate=48000:seed=705" \
  -af "bandpass=f=1250:w=850,aecho=0.8:0.5:22:0.18,afade=t=in:st=0:d=0.12,afade=t=out:st=0.42:d=0.33,volume=0.42" \
  -ar 48000 -ac 2 audio/sfx/brush_stroke.wav

ffmpeg -y -loglevel error \
  -f lavfi -i "anoisesrc=color=pink:duration=1.45:sample_rate=48000:seed=706" \
  -f lavfi -i "aevalsrc=0.42*sin(2*PI*(95+45*exp(-t/0.08))*t)*exp(-t/0.14):d=1.45:s=48000" \
  -filter_complex "
    [0:a]bandpass=f=680:w=580,tremolo=f=3.2:d=0.45,afade=t=in:st=0:d=0.08,afade=t=out:st=0.55:d=0.85,volume=0.52[splash];
    [1:a]lowpass=f=240,volume=0.45[dip];
    [splash][dip]amix=inputs=2:duration=first:normalize=0,
    aecho=0.8:0.55:32|64:0.20|0.12,afade=t=out:st=1.1:d=0.35[out]
  " -map "[out]" -ar 48000 -ac 2 audio/sfx/oar_stroke.wav

ffmpeg -y -loglevel error \
  -f lavfi -i "anoisesrc=color=pink:duration=2.4:sample_rate=48000:seed=707" \
  -f lavfi -i "anoisesrc=color=white:duration=2.4:sample_rate=48000:seed=708" \
  -filter_complex "
    [0:a]bandpass=f=980:w=620,tremolo=f=9.5:d=0.45,volume=0.38[stream];
    [1:a]bandpass=f=2400:w=1200,tremolo=f=5.0:d=0.35,volume=0.14[hiss];
    [stream][hiss]amix=inputs=2:duration=first:normalize=0,
    aecho=0.8:0.5:24:0.15,afade=t=in:st=0:d=0.18,afade=t=out:st=1.7:d=0.70[out]
  " -map "[out]" -ar 48000 -ac 2 audio/sfx/water_pour.wav

ffmpeg -y -loglevel error \
  -f lavfi -i "anoisesrc=color=brown:duration=0.65:sample_rate=48000:seed=709" \
  -f lavfi -i "aevalsrc=0.38*sin(2*PI*(190+110*t)*t)*exp(-t/0.22):d=0.65:s=48000" \
  -filter_complex "
    [0:a]bandpass=f=480:w=320,tremolo=f=11:d=0.5,volume=0.55[fiber];
    [1:a]bandpass=f=320:w=220,volume=0.35[twang];
    [fiber][twang]amix=inputs=2:duration=first:normalize=0,
    afade=t=in:st=0:d=0.02,afade=t=out:st=0.35:d=0.30[out]
  " -map "[out]" -ar 48000 -ac 2 audio/sfx/rope_taut.wav

ffmpeg -y -loglevel error \
  -f lavfi -i "anoisesrc=color=brown:duration=2.2:sample_rate=48000:seed=710" \
  -f lavfi -i "anoisesrc=color=pink:duration=2.2:sample_rate=48000:seed=711" \
  -f lavfi -i "aevalsrc=0.50*sin(2*PI*(58+35*exp(-t/0.09))*t)*exp(-t/0.22):d=2.2:s=48000" \
  -filter_complex "
    [0:a]bandpass=f=220:w=180,volume=0.72[slide];
    [1:a]bandpass=f=920:w=620,tremolo=f=3.0:d=0.35,volume=0.20[sand];
    [2:a]lowpass=f=150,volume=0.55[heave];
    [slide][sand][heave]amix=inputs=3:duration=first:normalize=0,
    aecho=0.8:0.55:35:0.18,afade=t=in:st=0:d=0.14,afade=t=out:st=1.65:d=0.55[out]
  " -map "[out]" -ar 48000 -ac 2 audio/sfx/sledge_drag.wav

ffmpeg -y -loglevel error \
  -f lavfi -i "anoisesrc=color=brown:duration=2.1:sample_rate=48000:seed=712" \
  -f lavfi -i "anoisesrc=color=pink:duration=2.1:sample_rate=48000:seed=713" \
  -filter_complex "
    [0:a]bandpass=f=250:w=180,tremolo=f=2.8:d=0.35,volume=0.68[stone];
    [1:a]bandpass=f=1350:w=700,volume=0.18[scrape];
    [stone][scrape]amix=inputs=2:duration=first:normalize=0,
    aecho=0.8:0.6:40|78:0.22|0.14,afade=t=in:st=0:d=0.18,afade=t=out:st=1.65:d=0.45[out]
  " -map "[out]" -ar 48000 -ac 2 audio/sfx/mortar_slide.wav

ffmpeg -y -loglevel error \
  -f lavfi -i "aevalsrc=(0.90*sin(2*PI*(38+82*exp(-t/0.055))*t)*exp(-t/0.38)+0.35*sin(2*PI*310*t)*exp(-t/0.032)):d=2.0:s=48000" \
  -f lavfi -i "anoisesrc=color=pink:duration=0.65:sample_rate=48000:seed=714" \
  -filter_complex "
    [0:a]lowpass=f=520[seat];
    [1:a]bandpass=f=1500:w=1100,afade=t=in:st=0:d=0.015,afade=t=out:st=0.08:d=0.52,adelay=20|20,volume=0.28[puff];
    [seat][puff]amix=inputs=2:duration=first:normalize=0,
    aecho=0.8:0.78:65|130:0.40|0.26,afade=t=in:st=0:d=0.004,afade=t=out:st=1.45:d=0.55[out]
  " -map "[out]" -ar 48000 -ac 2 audio/sfx/hero_seat.wav

# Mix all frame-locked foley events into one clean 92s stereo SFX stem
ffmpeg -y -loglevel error \
  -f lavfi -i "anullsrc=r=48000:cl=stereo:d=${DUR}" \
  -i audio/sfx/chisel_strike.wav \
  -i audio/sfx/chisel_split.wav \
  -i audio/sfx/lever_groan.wav \
  -i audio/sfx/stone_thud.wav \
  -i audio/sfx/brush_stroke.wav \
  -i audio/sfx/oar_stroke.wav \
  -i audio/sfx/water_pour.wav \
  -i audio/sfx/rope_taut.wav \
  -i audio/sfx/sledge_drag.wav \
  -i audio/sfx/mortar_slide.wav \
  -i audio/sfx/hero_seat.wav \
  -filter_complex "
    [1:a]asplit=2[ch1_r][ch2_r];
    [ch1_r]adelay=5600|5600,volume=0.48[ch1];
    [ch2_r]adelay=7350|7350,volume=0.52[ch2];
    [2:a]adelay=9150|9150,volume=0.62[ch3];
    [3:a]adelay=9650|9650,volume=0.45[lev];
    [4:a]adelay=11150|11150,volume=0.62[thud];

    [5:a]asplit=2[br1_r][br2_r];
    [br1_r]adelay=11500|11500,volume=0.40[br1];
    [br2_r]adelay=13200|13200,volume=0.38[br2];

    [6:a]asplit=4[o1_r][o2_r][o3_r][o4_r];
    [o1_r]adelay=18800|18800,volume=0.42[o1];
    [o2_r]adelay=21700|21700,volume=0.40[o2];
    [o3_r]adelay=24600|24600,volume=0.42[o3];
    [o4_r]adelay=27500|27500,volume=0.38[o4];

    [7:a]asplit=2[w1_r][w2_r];
    [w1_r]adelay=34900|34900,volume=0.52[w1];
    [w2_r]adelay=42100|42100,volume=0.42[w2];
    [8:a]adelay=39550|39550,volume=0.52[rope];

    [9:a]asplit=6[sl1_r][sl2_r][sl3_r][sl4_r][sl5_r][sl6_r];
    [sl1_r]adelay=39900|39900,volume=0.54[sl1];
    [sl2_r]adelay=42600|42600,volume=0.56[sl2];
    [sl3_r]adelay=46250|46250,volume=0.34[sl3];
    [sl4_r]adelay=49850|49850,volume=0.32[sl4];
    [sl5_r]adelay=53450|53450,volume=0.30[sl5];
    [sl6_r]adelay=56650|56650,volume=0.28[sl6];

    [10:a]asplit=2[m1_r][m2_r];
    [m1_r]adelay=61600|61600,volume=0.46[m1];
    [m2_r]adelay=65050|65050,volume=0.50[m2];
    [11:a]adelay=67350|67350,volume=0.78[seat];

    [0:a][ch1][ch2][ch3][lev][thud][br1][br2][o1][o2][o3][o4][w1][w2][rope][sl1][sl2][sl3][sl4][sl5][sl6][m1][m2][seat]
    amix=inputs=24:duration=first:normalize=0[out]
  " -map "[out]" -ar 48000 -ac 2 audio/sfx/stem_sfx.wav

# ---------------------------------------------------------------------------
# 3. MASTER 3-STEM MIX: Narration + Sidechain-Ducked Ambience + Foley/SFX
# ---------------------------------------------------------------------------
ffmpeg -y -loglevel error \
  -i audio/narration.wav \
  -i audio/sfx/stem_ambience.wav \
  -i audio/sfx/stem_sfx.wav \
  -filter_complex "
    [0:a]aformat=sample_rates=48000:channel_layouts=stereo,adelay=${LEAD_IN_MS}|${LEAD_IN_MS},volume=0.98,apad=whole_dur=${DUR},atrim=0:${DUR},asetpts=PTS-STARTPTS,asplit=2[narr][sc];
    [1:a]aformat=sample_rates=48000:channel_layouts=stereo,atrim=0:${DUR},asetpts=PTS-STARTPTS,volume=0.32[amb_raw];
    [amb_raw][sc]sidechaincompress=threshold=0.02:ratio=4:attack=80:release=350:makeup=1[amb];
    [2:a]aformat=sample_rates=48000:channel_layouts=stereo,atrim=0:${DUR},asetpts=PTS-STARTPTS,volume=0.72[sfx];
    [narr][amb][sfx]amix=inputs=3:duration=first:normalize=0,alimiter=limit=0.95,afade=t=in:st=0:d=0.3,afade=t=out:st=90.8:d=1.2[out]
  " -map "[out]" -ar 48000 -ac 2 audio/mix.wav

echo "Master 3-stem audio mix built: audio/mix.wav (${DUR}s)"
