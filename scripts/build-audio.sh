#!/usr/bin/env bash
set -euo pipefail

mkdir -p audio/sfx
DUR=72

echo "Building organic foley & ambience stems for 'Satu Batu, Seribu Tangan' (${DUR}s)..."

# ---------------------------------------------------------------------------
# 1. AMBIENCE BEDS (48kHz stereo, gently crossfaded per act with J/L overlap)
# ---------------------------------------------------------------------------

# Act 1 (0.0 - 11.9s): Cool resonant limestone quarry dawn ambience
ffmpeg -y -loglevel error \
  -f lavfi -i "anoisesrc=color=brown:duration=12.0:sample_rate=48000:seed=101" \
  -f lavfi -i "anoisesrc=color=pink:duration=12.0:sample_rate=48000:seed=102" \
  -filter_complex "
    [0:a]lowpass=f=240,volume=0.55[low];
    [1:a]bandpass=f=620:w=260,tremolo=f=0.14:d=0.35,volume=0.12[air];
    [low][air]amix=inputs=2:duration=first:normalize=0,
    aecho=0.8:0.75:55|95:0.35|0.25,
    afade=t=in:st=0:d=0.6,afade=t=out:st=11.0:d=1.0[out]
  " -map "[out]" -ar 48000 -ac 2 audio/sfx/amb_quarry.wav

# Act 2 (11.1 - 23.9s): Shimmering Nile water lapping + warm morning river breeze
ffmpeg -y -loglevel error \
  -f lavfi -i "anoisesrc=color=pink:duration=12.8:sample_rate=48000:seed=201" \
  -f lavfi -i "anoisesrc=color=brown:duration=12.8:sample_rate=48000:seed=202" \
  -filter_complex "
    [0:a]bandpass=f=480:w=420,tremolo=f=0.34:d=0.52,volume=0.22[lap];
    [1:a]lowpass=f=300,tremolo=f=0.18:d=0.30,volume=0.45[flow];
    [lap][flow]amix=inputs=2:duration=first:normalize=0,
    aecho=0.8:0.65:35|68:0.22|0.15,
    afade=t=in:st=0:d=0.8,afade=t=out:st=11.8:d=1.0[out]
  " -map "[out]" -ar 48000 -ac 2 audio/sfx/amb_nile.wav

# Act 3 (23.1 - 37.9s): Dry scorching midday desert wind + low plateau rumble
ffmpeg -y -loglevel error \
  -f lavfi -i "anoisesrc=color=brown:duration=14.8:sample_rate=48000:seed=301" \
  -f lavfi -i "anoisesrc=color=pink:duration=14.8:sample_rate=48000:seed=302" \
  -filter_complex "
    [0:a]lowpass=f=190,volume=0.52[rumble];
    [1:a]bandpass=f=380:w=280,tremolo=f=0.21:d=0.45,volume=0.20[gust];
    [rumble][gust]amix=inputs=2:duration=first:normalize=0,
    aecho=0.8:0.6:40|82:0.20|0.14,
    afade=t=in:st=0:d=0.8,afade=t=out:st=13.8:d=1.0[out]
  " -map "[out]" -ar 48000 -ac 2 audio/sfx/amb_desert.wav

# Act 4 (37.1 - 48.9s): Expansive afternoon wind across rising pyramid worksite
ffmpeg -y -loglevel error \
  -f lavfi -i "anoisesrc=color=brown:duration=11.8:sample_rate=48000:seed=401" \
  -f lavfi -i "anoisesrc=color=pink:duration=11.8:sample_rate=48000:seed=402" \
  -filter_complex "
    [0:a]lowpass=f=220,volume=0.48[base];
    [1:a]bandpass=f=540:w=340,tremolo=f=0.17:d=0.38,volume=0.20[wind];
    [base][wind]amix=inputs=2:duration=first:normalize=0,
    aecho=0.8:0.7:65|115:0.28|0.20,
    afade=t=in:st=0:d=0.8,afade=t=out:st=10.8:d=1.0[out]
  " -map "[out]" -ar 48000 -ac 2 audio/sfx/amb_ramp.wav

# Act 5 (48.1 - 59.4s): Intimate high-altitude breeze over smooth upper stone terrace
ffmpeg -y -loglevel error \
  -f lavfi -i "anoisesrc=color=pink:duration=11.3:sample_rate=48000:seed=501" \
  -f lavfi -i "anoisesrc=color=brown:duration=11.3:sample_rate=48000:seed=502" \
  -filter_complex "
    [0:a]bandpass=f=720:w=320,tremolo=f=0.15:d=0.35,volume=0.14[high];
    [1:a]lowpass=f=180,volume=0.34[low];
    [high][low]amix=inputs=2:duration=first:normalize=0,
    aecho=0.8:0.7:50|90:0.24|0.16,
    afade=t=in:st=0:d=0.8,afade=t=out:st=10.3:d=1.0[out]
  " -map "[out]" -ar 48000 -ac 2 audio/sfx/amb_terrace.wav

# Act 6 (58.6 - 72.0s): Dusk desert breeze + reverent warm low acoustic drone swell (D2/A2/D3/F3)
ffmpeg -y -loglevel error \
  -f lavfi -i "anoisesrc=color=brown:duration=13.4:sample_rate=48000:seed=601" \
  -f lavfi -i "anoisesrc=color=pink:duration=13.4:sample_rate=48000:seed=602" \
  -f lavfi -i "aevalsrc=(0.40*sin(2*PI*73.42*t)+0.28*sin(2*PI*110.0*t+0.4*sin(2*PI*0.18*t))+0.20*sin(2*PI*146.83*t)+0.10*sin(2*PI*174.61*t+0.3*sin(2*PI*0.12*t))+0.08*sin(2*PI*220.0*t)):d=13.4:s=48000" \
  -filter_complex "
    [0:a]lowpass=f=220,volume=0.45[w1];
    [1:a]bandpass=f=480:w=280,tremolo=f=0.13:d=0.4,volume=0.14[w2];
    [2:a]lowpass=f=360,highpass=f=55,aecho=0.8:0.85:90|160:0.45|0.32,
         afade=t=in:st=0.8:d=4.8,afade=t=out:st=10.8:d=2.6,volume=0.22[drone];
    [w1][w2][drone]amix=inputs=3:duration=first:normalize=0,
    afade=t=in:st=0:d=0.8,afade=t=out:st=12.4:d=1.0[out]
  " -map "[out]" -ar 48000 -ac 2 audio/sfx/amb_dusk.wav

# ---------------------------------------------------------------------------
# 2. FRAME-LOCKED FOLEY & PHYSICAL SFX
# ---------------------------------------------------------------------------

# Bronze chisel + wooden mallet strike + flying limestone chips
ffmpeg -y -loglevel error \
  -f lavfi -i "aevalsrc=(0.55*sin(2*PI*(155+95*exp(-t/0.025))*t)*exp(-t/0.065)+0.32*sin(2*PI*840*t)*exp(-t/0.045)+0.20*sin(2*PI*1690*t)*exp(-t/0.028)+0.12*sin(2*PI*2520*t)*exp(-t/0.018)):d=0.9:s=48000" \
  -f lavfi -i "anoisesrc=color=pink:duration=0.45:sample_rate=48000:seed=701" \
  -filter_complex "
    [0:a]lowpass=f=2800,highpass=f=60[hit];
    [1:a]bandpass=f=1850:w=1400,afade=t=in:st=0:d=0.015,afade=t=out:st=0.06:d=0.35,adelay=45|45,volume=0.35[chips];
    [hit][chips]amix=inputs=2:duration=first:normalize=0,
    aecho=0.8:0.7:42|88:0.32|0.20,afade=t=in:st=0:d=0.003,afade=t=out:st=0.65:d=0.25[out]
  " -map "[out]" -ar 48000 -ac 2 audio/sfx/chisel_strike.wav

# Final cleavage crack + cascading limestone grit (t = 3.70s)
ffmpeg -y -loglevel error \
  -f lavfi -i "aevalsrc=(0.65*sin(2*PI*(130+110*exp(-t/0.03))*t)*exp(-t/0.09)+0.30*sin(2*PI*790*t)*exp(-t/0.05)+0.18*sin(2*PI*1580*t)*exp(-t/0.03)):d=1.35:s=48000" \
  -f lavfi -i "anoisesrc=color=pink:duration=1.1:sample_rate=48000:seed=702" \
  -filter_complex "
    [0:a]lowpass=f=2400[hit];
    [1:a]bandpass=f=1300:w=1200,tremolo=f=14:d=0.55,afade=t=in:st=0:d=0.02,afade=t=out:st=0.25:d=0.8,adelay=60|60,volume=0.45[rubble];
    [hit][rubble]amix=inputs=2:duration=first:normalize=0,
    aecho=0.8:0.75:55|105:0.35|0.22,afade=t=out:st=1.05:d=0.3[out]
  " -map "[out]" -ar 48000 -ac 2 audio/sfx/chisel_split.wav

# Wooden lever groan & rock shift (t = 4.90s)
ffmpeg -y -loglevel error \
  -f lavfi -i "anoisesrc=color=brown:duration=1.6:sample_rate=48000:seed=703" \
  -f lavfi -i "aevalsrc=0.35*sin(2*PI*(88+22*sin(2*PI*1.6*t))*t)*exp(-t/0.9):d=1.6:s=48000" \
  -filter_complex "
    [0:a]bandpass=f=290:w=220,tremolo=f=4.5:d=0.45,volume=0.65[wood];
    [1:a]lowpass=f=220,volume=0.35[strain];
    [wood][strain]amix=inputs=2:duration=first:normalize=0,
    aecho=0.8:0.65:40|75:0.25|0.15,afade=t=in:st=0:d=0.15,afade=t=out:st=1.2:d=0.4[out]
  " -map "[out]" -ar 48000 -ac 2 audio/sfx/lever_groan.wav

# Heavy dull limestone settle onto wooden skids (t = 6.80s)
ffmpeg -y -loglevel error \
  -f lavfi -i "aevalsrc=0.85*sin(2*PI*(44+68*exp(-t/0.07))*t)*exp(-t/0.28):d=1.2:s=48000" \
  -f lavfi -i "anoisesrc=color=brown:duration=0.6:sample_rate=48000:seed=704" \
  -filter_complex "
    [0:a]lowpass=f=180[thud];
    [1:a]bandpass=f=340:w=260,afade=t=in:st=0:d=0.01,afade=t=out:st=0.12:d=0.45,volume=0.55[grit];
    [thud][grit]amix=inputs=2:duration=first:normalize=0,
    aecho=0.8:0.7:50|95:0.32|0.20,afade=t=in:st=0:d=0.005,afade=t=out:st=0.85:d=0.35[out]
  " -map "[out]" -ar 48000 -ac 2 audio/sfx/stone_thud.wav

# Wet reed brush stroking red ochre onto limestone (t = 8.10s, 9.10s)
ffmpeg -y -loglevel error \
  -f lavfi -i "anoisesrc=color=pink:duration=0.75:sample_rate=48000:seed=705" \
  -af "bandpass=f=1250:w=850,aecho=0.8:0.5:22:0.18,afade=t=in:st=0:d=0.12,afade=t=out:st=0.42:d=0.33,volume=0.42" \
  -ar 48000 -ac 2 audio/sfx/brush_stroke.wav

# Nile wooden oar dip + water pull splash + hull timber creak
ffmpeg -y -loglevel error \
  -f lavfi -i "anoisesrc=color=pink:duration=1.45:sample_rate=48000:seed=706" \
  -f lavfi -i "aevalsrc=0.42*sin(2*PI*(95+45*exp(-t/0.08))*t)*exp(-t/0.14):d=1.45:s=48000" \
  -filter_complex "
    [0:a]bandpass=f=680:w=580,tremolo=f=3.2:d=0.45,afade=t=in:st=0:d=0.08,afade=t=out:st=0.55:d=0.85,volume=0.52[splash];
    [1:a]lowpass=f=240,volume=0.45[dip];
    [splash][dip]amix=inputs=2:duration=first:normalize=0,
    aecho=0.8:0.55:32|64:0.20|0.12,afade=t=out:st=1.1:d=0.35[out]
  " -map "[out]" -ar 48000 -ac 2 audio/sfx/oar_stroke.wav

# Water pouring from terracotta amphora onto thirsty sand (t = 24.30s, 30.20s)
ffmpeg -y -loglevel error \
  -f lavfi -i "anoisesrc=color=pink:duration=2.1:sample_rate=48000:seed=707" \
  -f lavfi -i "anoisesrc=color=white:duration=2.1:sample_rate=48000:seed=708" \
  -filter_complex "
    [0:a]bandpass=f=980:w=620,tremolo=f=9.5:d=0.45,volume=0.38[stream];
    [1:a]bandpass=f=2400:w=1200,tremolo=f=5.0:d=0.35,volume=0.14[hiss];
    [stream][hiss]amix=inputs=2:duration=first:normalize=0,
    aecho=0.8:0.5:24:0.15,afade=t=in:st=0:d=0.18,afade=t=out:st=1.45:d=0.65[out]
  " -map "[out]" -ar 48000 -ac 2 audio/sfx/water_pour.wav

# Hemp rope snapping taut (t = 27.20s)
ffmpeg -y -loglevel error \
  -f lavfi -i "anoisesrc=color=brown:duration=0.65:sample_rate=48000:seed=709" \
  -f lavfi -i "aevalsrc=0.38*sin(2*PI*(190+110*t)*t)*exp(-t/0.22):d=0.65:s=48000" \
  -filter_complex "
    [0:a]bandpass=f=480:w=320,tremolo=f=11:d=0.5,volume=0.55[fiber];
    [1:a]bandpass=f=320:w=220,volume=0.35[twang];
    [fiber][twang]amix=inputs=2:duration=first:normalize=0,
    afade=t=in:st=0:d=0.02,afade=t=out:st=0.35:d=0.30[out]
  " -map "[out]" -ar 48000 -ac 2 audio/sfx/rope_taut.wav

# Heavy wooden sledge gliding across wetted sand + muffled rhythmic effort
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

# Close-up limestone sliding gently over wet gypsum mortar + lever creak (Act 5)
ffmpeg -y -loglevel error \
  -f lavfi -i "anoisesrc=color=brown:duration=2.1:sample_rate=48000:seed=712" \
  -f lavfi -i "anoisesrc=color=pink:duration=2.1:sample_rate=48000:seed=713" \
  -filter_complex "
    [0:a]bandpass=f=250:w=180,tremolo=f=2.8:d=0.35,volume=0.68[stone];
    [1:a]bandpass=f=1350:w=700,volume=0.18[scrape];
    [stone][scrape]amix=inputs=2:duration=first:normalize=0,
    aecho=0.8:0.6:40|78:0.22|0.14,afade=t=in:st=0:d=0.18,afade=t=out:st=1.65:d=0.45[out]
  " -map "[out]" -ar 48000 -ac 2 audio/sfx/mortar_slide.wav

# HERO MOMENT (t = 55.65s): Solid stone-to-stone click/seat + crisp golden dust puff
ffmpeg -y -loglevel error \
  -f lavfi -i "aevalsrc=(0.90*sin(2*PI*(38+82*exp(-t/0.055))*t)*exp(-t/0.38)+0.35*sin(2*PI*310*t)*exp(-t/0.032)):d=2.0:s=48000" \
  -f lavfi -i "anoisesrc=color=pink:duration=0.65:sample_rate=48000:seed=714" \
  -filter_complex "
    [0:a]lowpass=f=520[seat];
    [1:a]bandpass=f=1500:w=1100,afade=t=in:st=0:d=0.015,afade=t=out:st=0.08:d=0.52,adelay=20|20,volume=0.28[puff];
    [seat][puff]amix=inputs=2:duration=first:normalize=0,
    aecho=0.8:0.78:65|130:0.40|0.26,afade=t=in:st=0:d=0.004,afade=t=out:st=1.45:d=0.55[out]
  " -map "[out]" -ar 48000 -ac 2 audio/sfx/hero_seat.wav

# ---------------------------------------------------------------------------
# 3. MASTER 72s MIX (exact millisecond cue sync to timeline.js)
# ---------------------------------------------------------------------------
ffmpeg -y -loglevel error \
  -f lavfi -i "anullsrc=r=48000:cl=stereo:d=${DUR}" \
  -i audio/sfx/amb_quarry.wav \
  -i audio/sfx/amb_nile.wav \
  -i audio/sfx/amb_desert.wav \
  -i audio/sfx/amb_ramp.wav \
  -i audio/sfx/amb_terrace.wav \
  -i audio/sfx/amb_dusk.wav \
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
    [1:a]adelay=0|0,volume=0.42[a1];
    [2:a]adelay=11100|11100,volume=0.44[a2];
    [3:a]adelay=23100|23100,volume=0.42[a3];
    [4:a]adelay=37100|37100,volume=0.40[a4];
    [5:a]adelay=48100|48100,volume=0.36[a5];
    [6:a]adelay=58600|58600,volume=0.55[a6];

    [7:a]asplit=2[ch1_raw][ch2_raw];
    [ch1_raw]adelay=1200|1200,volume=0.72[ch1];
    [ch2_raw]adelay=2450|2450,volume=0.78[ch2];
    [8:a]adelay=3700|3700,volume=0.85[ch3];
    [9:a]adelay=4900|4900,volume=0.62[lev];
    [10:a]adelay=6800|6800,volume=0.82[thud];

    [11:a]asplit=2[br1_raw][br2_raw];
    [br1_raw]adelay=8100|8100,volume=0.52[br1];
    [br2_raw]adelay=9100|9100,volume=0.52[br2];

    [12:a]asplit=4[o1_r][o2_r][o3_r][o4_r];
    [o1_r]adelay=12400|12400,volume=0.62[o1];
    [o2_r]adelay=15200|15200,volume=0.60[o2];
    [o3_r]adelay=18000|18000,volume=0.62[o3];
    [o4_r]adelay=20800|20800,volume=0.58[o4];

    [13:a]asplit=2[w1_r][w2_r];
    [w1_r]adelay=24300|24300,volume=0.68[w1];
    [w2_r]adelay=30200|30200,volume=0.58[w2];
    [14:a]adelay=27200|27200,volume=0.66[rope];

    [15:a]asplit=6[sl1_r][sl2_r][sl3_r][sl4_r][sl5_r][sl6_r];
    [sl1_r]adelay=27700|27700,volume=0.76[sl1];
    [sl2_r]adelay=30650|30650,volume=0.78[sl2];
    [sl3_r]adelay=33650|33650,volume=0.74[sl3];
    [sl4_r]adelay=38550|38550,volume=0.45[sl4];
    [sl5_r]adelay=41850|41850,volume=0.42[sl5];
    [sl6_r]adelay=45050|45050,volume=0.38[sl6];

    [16:a]asplit=2[m1_r][m2_r];
    [m1_r]adelay=49500|49500,volume=0.68[m1];
    [m2_r]adelay=52800|52800,volume=0.72[m2];
    [17:a]adelay=55650|55650,volume=0.92[seat];

    [0:a][a1][a2][a3][a4][a5][a6][ch1][ch2][ch3][lev][thud][br1][br2][o1][o2][o3][o4][w1][w2][rope][sl1][sl2][sl3][sl4][sl5][sl6][m1][m2][seat]
    amix=inputs=30:duration=first:normalize=0,
    alimiter=limit=0.95,
    afade=t=in:st=0:d=0.35,
    afade=t=out:st=70.8:d=1.2[out]
  " -map "[out]" -ar 48000 -ac 2 audio/mix.wav

echo "Master audio mix built: audio/mix.wav"
