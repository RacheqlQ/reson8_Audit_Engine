export const humanNatureAuditInput = {
  "auditId": "78412398-68aa-4777-ad03-21610582f8f9",
  "evidence": {
    "upc": null,
    "isrc": "USSM19902992",
    "album": "Thriller",
    "genre": null,
    "label": "Sony Music",
    "title": "Human Nature",
    "artist": "Michael Jackson",
    "status": "completed",
    "sources": [
      {
        "url": "https://music.apple.com/us/album/human-nature/269572838?i=269573405&uo=4",
        "provider": "apple_music",
        "catalogId": "269573405",
        "sourceUrl": "https://music.apple.com/us/song/human-nature/269573405",
        "evidenceClass": "RECOGNIZED"
      },
      {
        "url": "https://tidal.com/browse/track/1781812",
        "provider": "tidal",
        "catalogId": "1781812",
        "sourceUrl": "https://tidal.com/browse/track/1781812",
        "evidenceClass": "RECOGNIZED"
      }
    ],
    "auditType": "AUDIO-BASED AUDIT",
    "catalogId": "USSM19902992",
    "catalogUrl": "https://music.apple.com/us/song/human-nature/269573405",
    "sourceType": "combined",
    "masterAudio": {
      "status": "uploaded",
      "channels": 2,
      "fileName": "Michael Jackson - Human Nature (Audio).mp3",
      "mimeType": "audio/mpeg",
      "sampleRate": 44100,
      "durationSeconds": 247.616
    },
    "releaseDate": "1982-11-30",
    "catalogSources": [
      {
        "url": "https://music.apple.com/us/album/human-nature/269572838?i=269573405&uo=4",
        "status": "recognized",
        "platform": "apple_music",
        "catalogId": "269573405",
        "canonicalUrl": "https://music.apple.com/us/song/human-nature/269573405"
      },
      {
        "url": "https://tidal.com/browse/track/1781812",
        "status": "recognized",
        "platform": "tidal",
        "catalogId": "1781812",
        "canonicalUrl": "https://tidal.com/browse/track/1781812"
      }
    ],
    "catalogMetadata": {
      "reason": "Spotify API returned HTTP 403 Forbidden for https://api.spotify.com/v1/search?q=isrc%3AUSSM19902992&type=track&market=US&limit=1. Spotify message: unknown Spotify API error. If the Spotify app is in Development Mode, verify that the Spotify",
      "lookupType": "isrc",
      "providerStatus": "unavailable"
    },
    "catalogPlatform": "spotify",
    "fieldProvenance": {
      "upc": "not_supplied",
      "isrc": "reconciled_tracks",
      "album": "reconciled_tracks",
      "label": "reconciled_tracks",
      "title": "reconciled_tracks",
      "artist": "reconciled_tracks",
      "releaseDate": "reconciled_tracks"
    },
    "sourceCombination": "combined",
    "metadataSourcesChecked": [
      "Apple Music",
      "TIDAL",
      "Spotify"
    ],
    "providerResponses": [
      "Apple Music: recognized",
      "TIDAL: recognized",
      "Spotify: unavailable"
    ]
  },
  "sonicDna": {
    "bpm": null,
    "key": null,
    "mode": null,
    "channels": 2,
    "moodTags": [
      "driving",
      "dark"
    ],
    "rmsEnergy": 0.11652247035198775,
    "provenance": "uploaded_audio_master",
    "sampleRate": 44100,
    "limitations": [
      "The tonal centre remains provisional. A stable window consensus was not reached across the analyzed audio segments. Resampled candidate rankings are not stable enough for confirmation. The leading candidate is too close to its runner-up. Adjacent Circle of Fifths candidates remain close.",
      "Tempo could not be determined reliably from the supplied audio."
    ],
    "genreContext": [
      "Pop"
    ],
    "loudnessLufs": -14.9,
    "rmsLevelDbfs": -18.671806332438404,
    "truePeakDbfs": -0.5,
    "evidenceClass": "OBSERVED",
    "keyCandidates": [
      {
        "key": "E",
        "mode": "minor",
        "score": 1.202226
      },
      {
        "key": "B",
        "mode": "minor",
        "score": 1.178488
      },
      {
        "key": "A",
        "mode": "minor",
        "score": 1.15332
      },
      {
        "key": "A",
        "mode": "major",
        "score": 1.09407
      },
      {
        "key": "D",
        "mode": "major",
        "score": 1.069498
      }
    ],
    "keyConfidence": 0.07729653161584492,
    "vocalFeatures": {
      "method": "autocorrelation_voiced_periodicity",
      "status": "signal_diagnostics_only",
      "labelBasis": "Section boundaries use windowed spectral-flux novelty, RMS level changes, chroma movement and vocal-band activity changes. Repeated-section similarity and measured boundary energy/vocal contrasts inform provisional labels; position alone does not establish Intro or Outro.",
      "provenance": "SIGNAL_DERIVED_NO_STEM_WORKER",
      "limitations": [
        "Vocal-band activity and 70–500 Hz F0 candidates are inferred from the mixed uploaded master; this is not proof of human vocals, and instruments can produce similar energy and periodicity.",
        "No source separation or human-voice classifier is used; singing versus rap, lead versus backing, singer count, lyrics and delivery quality are not determined.",
        "Arrangement labels and transition triggers are deterministic provisional hypotheses and require human listening confirmation."
      ],
      "sampledFrames": 501,
      "schemaVersion": "1.0.0",
      "voicePresence": "undetermined",
      "analysisReason": "Percentage counts windows exceeding provisional 250–3500 Hz band-salience and spectral-harmonicity thresholds; it is not a calibrated probability of human vocals.",
      "analysisStatus": "MEASURED_SIGNAL",
      "periodicFrames": 302,
      "vocalF0RangeHz": {
        "p10": 83.9,
        "p90": 126.2
      },
      "vocalMedianF0Hz": 108.7,
      "inferredSections": [
        {
          "index": 1,
          "label": "Section 1",
          "endSeconds": 2,
          "provisional": true,
          "startSeconds": 0
        },
        {
          "index": 2,
          "label": "Section 2",
          "endSeconds": 14,
          "provisional": true,
          "startSeconds": 2
        },
        {
          "index": 3,
          "label": "Section 3",
          "endSeconds": 76,
          "provisional": true,
          "startSeconds": 14
        },
        {
          "index": 4,
          "label": "Section 4",
          "endSeconds": 84,
          "provisional": true,
          "startSeconds": 76
        },
        {
          "index": 5,
          "label": "Section 5",
          "endSeconds": 94,
          "provisional": true,
          "startSeconds": 84
        },
        {
          "index": 6,
          "label": "Section 6",
          "endSeconds": 118,
          "provisional": true,
          "startSeconds": 94
        },
        {
          "index": 7,
          "label": "Section 7",
          "endSeconds": 126,
          "provisional": true,
          "startSeconds": 118
        },
        {
          "index": 8,
          "label": "Section 8",
          "endSeconds": 136,
          "provisional": true,
          "startSeconds": 126
        },
        {
          "index": 9,
          "label": "Section 9",
          "endSeconds": 156,
          "provisional": true,
          "startSeconds": 136
        },
        {
          "index": 10,
          "label": "Section 10",
          "endSeconds": 220,
          "provisional": true,
          "startSeconds": 156
        },
        {
          "index": 11,
          "label": "Section 11",
          "endSeconds": 247.61578231292518,
          "provisional": true,
          "startSeconds": 220
        }
      ],
      "vocalPresencePct": 66,
      "activeWindowCount": 1757,
      "lowerFundamentalHz": 81.66666666666667,
      "upperFundamentalHz": 268.9024390243902,
      "analysisWindowCount": 2664,
      "detectedTransitions": [
        {
          "id": "T1",
          "reason": "Energy rise",
          "toLabel": "Section 2",
          "fromLabel": "Section 1",
          "timestampSeconds": 2
        },
        {
          "id": "T2",
          "reason": "Spectral change",
          "toLabel": "Section 3",
          "fromLabel": "Section 2",
          "timestampSeconds": 14
        },
        {
          "id": "T3",
          "reason": "Energy drop",
          "toLabel": "Section 4",
          "fromLabel": "Section 3",
          "timestampSeconds": 76
        },
        {
          "id": "T4",
          "reason": "Vocal re-entry",
          "toLabel": "Section 5",
          "fromLabel": "Section 4",
          "timestampSeconds": 84
        },
        {
          "id": "T5",
          "reason": "Vocal re-entry",
          "toLabel": "Section 6",
          "fromLabel": "Section 5",
          "timestampSeconds": 94
        },
        {
          "id": "T6",
          "reason": "Spectral change",
          "toLabel": "Section 7",
          "fromLabel": "Section 6",
          "timestampSeconds": 118
        },
        {
          "id": "T7",
          "reason": "Spectral change",
          "toLabel": "Section 8",
          "fromLabel": "Section 7",
          "timestampSeconds": 126
        },
        {
          "id": "T8",
          "reason": "Spectral change",
          "toLabel": "Section 9",
          "fromLabel": "Section 8",
          "timestampSeconds": 136
        },
        {
          "id": "T9",
          "reason": "Vocal re-entry",
          "toLabel": "Section 10",
          "fromLabel": "Section 9",
          "timestampSeconds": 156
        },
        {
          "id": "T10",
          "reason": "Spectral change",
          "toLabel": "Section 11",
          "fromLabel": "Section 10",
          "timestampSeconds": 220
        }
      ],
      "medianFundamentalHz": 102.56035825545172,
      "vocalActivityStatus": "SIGNAL_ACTIVITY_DETECTED",
      "vocalBandEnergyDbfs": -23.5,
      "vocalActivityIntervals": [
        {
          "endSeconds": 8.916462585034013,
          "startSeconds": 1.1145578231292517
        },
        {
          "endSeconds": 16.81124716553288,
          "startSeconds": 9.845260770975056
        },
        {
          "endSeconds": 19.4118820861678,
          "startSeconds": 17.46140589569161
        },
        {
          "endSeconds": 21.5481179138322,
          "startSeconds": 20.06204081632653
        },
        {
          "endSeconds": 27.30666666666667,
          "startSeconds": 22.291156462585032
        },
        {
          "endSeconds": 29.628662131519274,
          "startSeconds": 27.86394557823129
        },
        {
          "endSeconds": 35.944489795918365,
          "startSeconds": 30.1859410430839
        },
        {
          "endSeconds": 39.84544217687075,
          "startSeconds": 36.6875283446712
        },
        {
          "endSeconds": 74.76825396825397,
          "startSeconds": 40.40272108843537
        },
        {
          "endSeconds": 76.44009070294784,
          "startSeconds": 75.3255328798186
        },
        {
          "endSeconds": 78.57632653061225,
          "startSeconds": 77.09024943310658
        },
        {
          "endSeconds": 81.36272108843538,
          "startSeconds": 79.50512471655328
        },
        {
          "endSeconds": 91.67238095238095,
          "startSeconds": 82.29151927437641
        },
        {
          "endSeconds": 135.2330158730159,
          "startSeconds": 92.22965986394559
        },
        {
          "endSeconds": 136.71909297052153,
          "startSeconds": 135.8831746031746
        },
        {
          "endSeconds": 137.9265306122449,
          "startSeconds": 137.27637188208618
        },
        {
          "endSeconds": 147.40027210884352,
          "startSeconds": 138.85532879818595
        },
        {
          "endSeconds": 166.34775510204082,
          "startSeconds": 149.72226757369614
        },
        {
          "endSeconds": 171.54902494331066,
          "startSeconds": 166.99791383219954
        },
        {
          "endSeconds": 176.84317460317462,
          "startSeconds": 172.10630385487528
        },
        {
          "endSeconds": 180.09396825396826,
          "startSeconds": 177.40045351473924
        },
        {
          "endSeconds": 198.4841723356009,
          "startSeconds": 181.2085260770975
        },
        {
          "endSeconds": 207.49351473922903,
          "startSeconds": 199.04145124716553
        },
        {
          "endSeconds": 241.85904761904763,
          "startSeconds": 208.60807256235827
        }
      ],
      "periodicityActivityRatio": 0.6028
    },
    "alternateTempo": 47,
    "dynamicRangeDb": 11.057851031846582,
    "energyOverTime": [
      {
        "value": -158.39212391088304,
        "timeSeconds": 0.5
      },
      {
        "value": -19.40670840488768,
        "timeSeconds": 1.5
      },
      {
        "value": -19.952192234290433,
        "timeSeconds": 2.5
      },
      {
        "value": -18.890878094916314,
        "timeSeconds": 3.5
      },
      {
        "value": -21.23616806651835,
        "timeSeconds": 4.5
      },
      {
        "value": -16.718100084816847,
        "timeSeconds": 5.5
      },
      {
        "value": -18.31205260164279,
        "timeSeconds": 6.5
      },
      {
        "value": -17.410313850231056,
        "timeSeconds": 7.5
      },
      {
        "value": -18.941690458799375,
        "timeSeconds": 8.5
      },
      {
        "value": -16.892614757240004,
        "timeSeconds": 9.5
      },
      {
        "value": -19.04737958450305,
        "timeSeconds": 10.5
      },
      {
        "value": -16.745646379909683,
        "timeSeconds": 11.5
      },
      {
        "value": -19.246416542278702,
        "timeSeconds": 12.5
      },
      {
        "value": -20.040924134201585,
        "timeSeconds": 13.5
      },
      {
        "value": -18.992857342653686,
        "timeSeconds": 14.5
      },
      {
        "value": -18.202854838961517,
        "timeSeconds": 15.5
      },
      {
        "value": -17.055646775995193,
        "timeSeconds": 16.5
      },
      {
        "value": -19.58696982568379,
        "timeSeconds": 17.5
      },
      {
        "value": -18.12135276458716,
        "timeSeconds": 18.5
      },
      {
        "value": -19.311605833323526,
        "timeSeconds": 19.5
      },
      {
        "value": -20.61603800735153,
        "timeSeconds": 20.5
      },
      {
        "value": -17.998709393500732,
        "timeSeconds": 21.5
      },
      {
        "value": -18.744498286692593,
        "timeSeconds": 22.5
      },
      {
        "value": -18.387636619983446,
        "timeSeconds": 23.5
      },
      {
        "value": -20.11776997152326,
        "timeSeconds": 24.5
      },
      {
        "value": -18.31565697608946,
        "timeSeconds": 25.5
      },
      {
        "value": -18.641520457074087,
        "timeSeconds": 26.5
      },
      {
        "value": -19.115063036242674,
        "timeSeconds": 27.5
      },
      {
        "value": -17.679675619207575,
        "timeSeconds": 28.5
      },
      {
        "value": -18.462499523495005,
        "timeSeconds": 29.5
      },
      {
        "value": -17.50756697883864,
        "timeSeconds": 30.5
      },
      {
        "value": -19.220400146673025,
        "timeSeconds": 31.5
      },
      {
        "value": -16.985691018544006,
        "timeSeconds": 32.5
      },
      {
        "value": -19.055851131515304,
        "timeSeconds": 33.5
      },
      {
        "value": -19.104266535180944,
        "timeSeconds": 34.5
      },
      {
        "value": -19.167586197006802,
        "timeSeconds": 35.5
      },
      {
        "value": -19.348602983734434,
        "timeSeconds": 36.5
      },
      {
        "value": -17.545164183042345,
        "timeSeconds": 37.5
      },
      {
        "value": -16.60770272216196,
        "timeSeconds": 38.5
      },
      {
        "value": -19.50573023085612,
        "timeSeconds": 39.5
      },
      {
        "value": -19.281944206542896,
        "timeSeconds": 40.5
      },
      {
        "value": -19.91828577053839,
        "timeSeconds": 41.5
      },
      {
        "value": -17.56858186821795,
        "timeSeconds": 42.5
      },
      {
        "value": -17.030184748748603,
        "timeSeconds": 43.5
      },
      {
        "value": -21.415171373513402,
        "timeSeconds": 44.5
      },
      {
        "value": -17.434326780034837,
        "timeSeconds": 45.5
      },
      {
        "value": -19.233689801510092,
        "timeSeconds": 46.5
      },
      {
        "value": -17.401226836866424,
        "timeSeconds": 47.5
      },
      {
        "value": -18.598930700658997,
        "timeSeconds": 48.5
      },
      {
        "value": -17.240737590763086,
        "timeSeconds": 49.5
      },
      {
        "value": -17.764239219995023,
        "timeSeconds": 50.5
      },
      {
        "value": -18.1899340726585,
        "timeSeconds": 51.5
      },
      {
        "value": -17.05256262779597,
        "timeSeconds": 52.5
      },
      {
        "value": -21.005490299031653,
        "timeSeconds": 53.5
      },
      {
        "value": -22.493385761380914,
        "timeSeconds": 54.5
      },
      {
        "value": -18.40473801577787,
        "timeSeconds": 55.5
      },
      {
        "value": -17.938572964618224,
        "timeSeconds": 56.5
      },
      {
        "value": -17.564392426512853,
        "timeSeconds": 57.5
      },
      {
        "value": -21.58557420642294,
        "timeSeconds": 58.5
      },
      {
        "value": -19.94689088594104,
        "timeSeconds": 59.5
      },
      {
        "value": -19.007608710156294,
        "timeSeconds": 60.5
      },
      {
        "value": -16.682252285027733,
        "timeSeconds": 61.5
      },
      {
        "value": -19.044511320899485,
        "timeSeconds": 62.5
      },
      {
        "value": -18.845235514616327,
        "timeSeconds": 63.5
      },
      {
        "value": -19.682236729141962,
        "timeSeconds": 64.5
      },
      {
        "value": -18.683570837186856,
        "timeSeconds": 65.5
      },
      {
        "value": -18.17828663866222,
        "timeSeconds": 66.5
      },
      {
        "value": -18.11131783576592,
        "timeSeconds": 67.5
      },
      {
        "value": -18.186199753122512,
        "timeSeconds": 68.5
      },
      {
        "value": -19.561248498998186,
        "timeSeconds": 69.5
      },
      {
        "value": -20.170520109377197,
        "timeSeconds": 70.5
      },
      {
        "value": -18.09123512190246,
        "timeSeconds": 71.5
      },
      {
        "value": -19.110123277771827,
        "timeSeconds": 72.5
      },
      {
        "value": -18.798755463860598,
        "timeSeconds": 73.5
      },
      {
        "value": -18.602428089546187,
        "timeSeconds": 74.5
      },
      {
        "value": -21.648711118401085,
        "timeSeconds": 75.5
      },
      {
        "value": -18.88217824959501,
        "timeSeconds": 76.5
      },
      {
        "value": -17.735027723320023,
        "timeSeconds": 77.5
      },
      {
        "value": -18.36081716686027,
        "timeSeconds": 78.5
      },
      {
        "value": -18.962845386476673,
        "timeSeconds": 79.5
      },
      {
        "value": -19.985573366155386,
        "timeSeconds": 80.5
      },
      {
        "value": -17.92620341788102,
        "timeSeconds": 81.5
      },
      {
        "value": -20.94868423533526,
        "timeSeconds": 82.5
      },
      {
        "value": -17.706697709236746,
        "timeSeconds": 83.5
      },
      {
        "value": -17.75036631610518,
        "timeSeconds": 84.5
      },
      {
        "value": -18.23807135963238,
        "timeSeconds": 85.5
      },
      {
        "value": -18.698826565900355,
        "timeSeconds": 86.5
      },
      {
        "value": -17.8564091195149,
        "timeSeconds": 87.5
      },
      {
        "value": -17.078423899889085,
        "timeSeconds": 88.5
      },
      {
        "value": -19.275920621296734,
        "timeSeconds": 89.5
      },
      {
        "value": -16.80897133438173,
        "timeSeconds": 90.5
      },
      {
        "value": -18.281979222207877,
        "timeSeconds": 91.5
      },
      {
        "value": -16.97652139758726,
        "timeSeconds": 92.5
      },
      {
        "value": -17.405234025836524,
        "timeSeconds": 93.5
      },
      {
        "value": -19.061904776661848,
        "timeSeconds": 94.5
      },
      {
        "value": -19.053397440182785,
        "timeSeconds": 95.5
      },
      {
        "value": -18.508990280541994,
        "timeSeconds": 96.5
      },
      {
        "value": -18.044375217663053,
        "timeSeconds": 97.5
      },
      {
        "value": -17.75232825218112,
        "timeSeconds": 98.5
      },
      {
        "value": -19.527260177328316,
        "timeSeconds": 99.5
      },
      {
        "value": -18.718685542579475,
        "timeSeconds": 100.5
      },
      {
        "value": -20.321293148869106,
        "timeSeconds": 101.5
      },
      {
        "value": -18.138098816852718,
        "timeSeconds": 102.5
      },
      {
        "value": -18.436051016614037,
        "timeSeconds": 103.5
      },
      {
        "value": -17.37544552319719,
        "timeSeconds": 104.5
      },
      {
        "value": -19.01769854912599,
        "timeSeconds": 105.5
      },
      {
        "value": -20.628719406813598,
        "timeSeconds": 106.5
      },
      {
        "value": -17.2919982870518,
        "timeSeconds": 107.5
      },
      {
        "value": -17.274170074086342,
        "timeSeconds": 108.5
      },
      {
        "value": -17.40069645210245,
        "timeSeconds": 109.5
      },
      {
        "value": -18.954767619689424,
        "timeSeconds": 110.5
      },
      {
        "value": -23.69528066211176,
        "timeSeconds": 111.5
      },
      {
        "value": -17.91682929718904,
        "timeSeconds": 112.5
      },
      {
        "value": -17.877206326152937,
        "timeSeconds": 113.5
      },
      {
        "value": -18.652809225522944,
        "timeSeconds": 114.5
      },
      {
        "value": -17.128598140176624,
        "timeSeconds": 115.5
      },
      {
        "value": -19.029771943666386,
        "timeSeconds": 116.5
      },
      {
        "value": -16.720339184517528,
        "timeSeconds": 117.5
      },
      {
        "value": -19.06195819484196,
        "timeSeconds": 118.5
      },
      {
        "value": -17.71882928164048,
        "timeSeconds": 119.5
      },
      {
        "value": -17.58738926141227,
        "timeSeconds": 120.5
      },
      {
        "value": -19.36386431247276,
        "timeSeconds": 121.5
      },
      {
        "value": -18.272885896172923,
        "timeSeconds": 122.5
      },
      {
        "value": -20.816991527078827,
        "timeSeconds": 123.5
      },
      {
        "value": -20.982592331299866,
        "timeSeconds": 124.5
      },
      {
        "value": -17.16496911930645,
        "timeSeconds": 125.5
      },
      {
        "value": -19.206890819120947,
        "timeSeconds": 126.5
      },
      {
        "value": -18.54500001672719,
        "timeSeconds": 127.5
      },
      {
        "value": -17.76779872753557,
        "timeSeconds": 128.5
      },
      {
        "value": -20.806820399928508,
        "timeSeconds": 129.5
      },
      {
        "value": -16.37049581968027,
        "timeSeconds": 130.5
      },
      {
        "value": -17.723375654361085,
        "timeSeconds": 131.5
      },
      {
        "value": -16.9776817099854,
        "timeSeconds": 132.5
      },
      {
        "value": -18.790144886438785,
        "timeSeconds": 133.5
      },
      {
        "value": -17.022559546292165,
        "timeSeconds": 134.5
      },
      {
        "value": -19.43043799092495,
        "timeSeconds": 135.5
      },
      {
        "value": -17.859615711059853,
        "timeSeconds": 136.5
      },
      {
        "value": -19.942327124882176,
        "timeSeconds": 137.5
      },
      {
        "value": -19.334542555115767,
        "timeSeconds": 138.5
      },
      {
        "value": -17.650169313364785,
        "timeSeconds": 139.5
      },
      {
        "value": -19.81080185773336,
        "timeSeconds": 140.5
      },
      {
        "value": -17.88436867763206,
        "timeSeconds": 141.5
      },
      {
        "value": -20.273154185109462,
        "timeSeconds": 142.5
      },
      {
        "value": -18.559190448741308,
        "timeSeconds": 143.5
      },
      {
        "value": -18.883711922201044,
        "timeSeconds": 144.5
      },
      {
        "value": -19.148685127015646,
        "timeSeconds": 145.5
      },
      {
        "value": -17.53374773647987,
        "timeSeconds": 146.5
      },
      {
        "value": -18.878529063025788,
        "timeSeconds": 147.5
      },
      {
        "value": -18.493376286889237,
        "timeSeconds": 148.5
      },
      {
        "value": -17.054089942310245,
        "timeSeconds": 149.5
      },
      {
        "value": -19.622742661523578,
        "timeSeconds": 150.5
      },
      {
        "value": -17.668596632573593,
        "timeSeconds": 151.5
      },
      {
        "value": -16.512489119751738,
        "timeSeconds": 152.5
      },
      {
        "value": -16.171166905029317,
        "timeSeconds": 153.5
      },
      {
        "value": -18.446799381390225,
        "timeSeconds": 154.5
      },
      {
        "value": -18.20464763202308,
        "timeSeconds": 155.5
      },
      {
        "value": -20.071419445294218,
        "timeSeconds": 156.5
      },
      {
        "value": -19.14966220730015,
        "timeSeconds": 157.5
      },
      {
        "value": -19.14460110586837,
        "timeSeconds": 158.5
      },
      {
        "value": -17.91221100710212,
        "timeSeconds": 159.5
      },
      {
        "value": -18.617041478319482,
        "timeSeconds": 160.5
      },
      {
        "value": -19.50824177507024,
        "timeSeconds": 161.5
      },
      {
        "value": -18.914850273590915,
        "timeSeconds": 162.5
      },
      {
        "value": -19.83071939019939,
        "timeSeconds": 163.5
      },
      {
        "value": -19.186751176286613,
        "timeSeconds": 164.5
      },
      {
        "value": -17.75253807246857,
        "timeSeconds": 165.5
      },
      {
        "value": -18.7685463381017,
        "timeSeconds": 166.5
      },
      {
        "value": -18.557656657419695,
        "timeSeconds": 167.5
      },
      {
        "value": -19.61970884944887,
        "timeSeconds": 168.5
      },
      {
        "value": -17.626846954640513,
        "timeSeconds": 169.5
      },
      {
        "value": -18.002786359610848,
        "timeSeconds": 170.5
      },
      {
        "value": -18.387939948481687,
        "timeSeconds": 171.5
      },
      {
        "value": -18.346403118737868,
        "timeSeconds": 172.5
      },
      {
        "value": -22.904568499660655,
        "timeSeconds": 173.5
      },
      {
        "value": -17.00817686643492,
        "timeSeconds": 174.5
      },
      {
        "value": -17.514332633621134,
        "timeSeconds": 175.5
      },
      {
        "value": -18.066759396746782,
        "timeSeconds": 176.5
      },
      {
        "value": -18.92830418894078,
        "timeSeconds": 177.5
      },
      {
        "value": -24.92635450038419,
        "timeSeconds": 178.5
      },
      {
        "value": -17.46784198822979,
        "timeSeconds": 179.5
      },
      {
        "value": -17.711900855329823,
        "timeSeconds": 180.5
      },
      {
        "value": -17.721795274577275,
        "timeSeconds": 181.5
      },
      {
        "value": -17.34144844743068,
        "timeSeconds": 182.5
      },
      {
        "value": -18.73547747937288,
        "timeSeconds": 183.5
      },
      {
        "value": -17.917440815880383,
        "timeSeconds": 184.5
      },
      {
        "value": -17.780105106259565,
        "timeSeconds": 185.5
      },
      {
        "value": -18.826692094760208,
        "timeSeconds": 186.5
      },
      {
        "value": -17.988601762792996,
        "timeSeconds": 187.5
      },
      {
        "value": -19.123387931902585,
        "timeSeconds": 188.5
      },
      {
        "value": -17.97241646529024,
        "timeSeconds": 189.5
      },
      {
        "value": -18.75108784589216,
        "timeSeconds": 190.5
      },
      {
        "value": -17.88064587123121,
        "timeSeconds": 191.5
      },
      {
        "value": -17.570187270323725,
        "timeSeconds": 192.5
      },
      {
        "value": -17.81973964124125,
        "timeSeconds": 193.5
      },
      {
        "value": -19.80460059949289,
        "timeSeconds": 194.5
      },
      {
        "value": -17.73559118276822,
        "timeSeconds": 195.5
      },
      {
        "value": -17.695167195870283,
        "timeSeconds": 196.5
      },
      {
        "value": -18.26399571998,
        "timeSeconds": 197.5
      },
      {
        "value": -21.4012076814401,
        "timeSeconds": 198.5
      },
      {
        "value": -20.92428727904108,
        "timeSeconds": 199.5
      },
      {
        "value": -17.95300458431019,
        "timeSeconds": 200.5
      },
      {
        "value": -18.39499085044542,
        "timeSeconds": 201.5
      },
      {
        "value": -18.88831752334523,
        "timeSeconds": 202.5
      },
      {
        "value": -19.16948502048625,
        "timeSeconds": 203.5
      },
      {
        "value": -24.655818041207258,
        "timeSeconds": 204.5
      },
      {
        "value": -17.41305650934291,
        "timeSeconds": 205.5
      },
      {
        "value": -17.794223958780716,
        "timeSeconds": 206.5
      },
      {
        "value": -17.89019579880948,
        "timeSeconds": 207.5
      },
      {
        "value": -20.1253160582799,
        "timeSeconds": 208.5
      },
      {
        "value": -24.30293955922428,
        "timeSeconds": 209.5
      },
      {
        "value": -17.24892171856141,
        "timeSeconds": 210.5
      },
      {
        "value": -18.306476599185913,
        "timeSeconds": 211.5
      },
      {
        "value": -17.25332355820056,
        "timeSeconds": 212.5
      },
      {
        "value": -20.987411995301617,
        "timeSeconds": 213.5
      },
      {
        "value": -21.860546920861673,
        "timeSeconds": 214.5
      },
      {
        "value": -19.649779757916434,
        "timeSeconds": 215.5
      },
      {
        "value": -16.738971225758128,
        "timeSeconds": 216.5
      },
      {
        "value": -18.86505338694856,
        "timeSeconds": 217.5
      },
      {
        "value": -18.671734054125665,
        "timeSeconds": 218.5
      },
      {
        "value": -19.851264231888088,
        "timeSeconds": 219.5
      },
      {
        "value": -17.1635600219026,
        "timeSeconds": 220.5
      },
      {
        "value": -17.549460847496462,
        "timeSeconds": 221.5
      },
      {
        "value": -19.121728341106966,
        "timeSeconds": 222.5
      },
      {
        "value": -18.873433335181385,
        "timeSeconds": 223.5
      },
      {
        "value": -18.898642977722872,
        "timeSeconds": 224.5
      },
      {
        "value": -16.876758053325585,
        "timeSeconds": 225.5
      },
      {
        "value": -19.32232359726588,
        "timeSeconds": 226.5
      },
      {
        "value": -19.20014176996378,
        "timeSeconds": 227.5
      },
      {
        "value": -17.940694224734237,
        "timeSeconds": 228.5
      },
      {
        "value": -20.071734997772687,
        "timeSeconds": 229.5
      },
      {
        "value": -16.821045558421833,
        "timeSeconds": 230.5
      },
      {
        "value": -19.802216615599857,
        "timeSeconds": 231.5
      },
      {
        "value": -19.754804947603287,
        "timeSeconds": 232.5
      },
      {
        "value": -18.662615564649666,
        "timeSeconds": 233.5
      },
      {
        "value": -19.258797887351637,
        "timeSeconds": 234.5
      },
      {
        "value": -17.190981589700094,
        "timeSeconds": 235.5
      },
      {
        "value": -17.457648302484902,
        "timeSeconds": 236.5
      },
      {
        "value": -20.675987176531155,
        "timeSeconds": 237.5
      },
      {
        "value": -25.50289967221753,
        "timeSeconds": 238.5
      },
      {
        "value": -32.792131624179476,
        "timeSeconds": 239.5
      },
      {
        "value": -40.22701130092976,
        "timeSeconds": 240.5
      },
      {
        "value": -44.11143087290493,
        "timeSeconds": 241.5
      },
      {
        "value": -50.34060833363479,
        "timeSeconds": 242.5
      },
      {
        "value": -60.996098413238606,
        "timeSeconds": 243.5
      },
      {
        "value": -72.00954963381739,
        "timeSeconds": 244.5
      },
      {
        "value": -82.90609766139666,
        "timeSeconds": 245.5
      },
      {
        "value": -92.50136678531364,
        "timeSeconds": 246.5
      },
      {
        "value": -240,
        "timeSeconds": 247.30789115646257
      }
    ],
    "keyTuningCents": 12.482166638470662,
    "rhythmFeatures": {
      "bpm": null,
      "method": "high_frequency_transient_autocorrelation",
      "status": "insufficient_evidence",
      "confidence": 0.0601,
      "tempoVerdict": {
        "vote_share": 0.58,
        "explanation": "Tempo candidate prominence is too weak to support a reliable result.",
        "reason_codes": [
          "LOW_TRANSIENT_PROMINENCE",
          "LOW_VOTE_CONSENSUS_OR_MARGIN",
          "OCTAVE_METRICAL_AMBIGUITY"
        ],
        "raw_candidates": [
          {
            "bpm": 62,
            "weight": 0.10317,
            "prominence": 0.1,
            "window_index": 0
          },
          {
            "bpm": 186,
            "weight": 0.094477,
            "prominence": 0.1,
            "window_index": 0
          },
          {
            "bpm": 190,
            "weight": 0.094477,
            "prominence": 0.1,
            "window_index": 0
          },
          {
            "bpm": 46,
            "weight": 0.088958,
            "prominence": 0.1,
            "window_index": 0
          },
          {
            "bpm": 180,
            "weight": 0.087632,
            "prominence": 0.1,
            "window_index": 0
          },
          {
            "bpm": 124,
            "weight": 0.047231,
            "prominence": 0,
            "window_index": 0
          },
          {
            "bpm": 46,
            "weight": 0.041372,
            "prominence": 0,
            "window_index": 1
          },
          {
            "bpm": 117,
            "weight": 0.038644,
            "prominence": 0,
            "window_index": 1
          },
          {
            "bpm": 75,
            "weight": 0.036566,
            "prominence": 0,
            "window_index": 1
          },
          {
            "bpm": 186,
            "weight": 0.033039,
            "prominence": 0,
            "window_index": 1
          },
          {
            "bpm": 190,
            "weight": 0.033039,
            "prominence": 0,
            "window_index": 1
          },
          {
            "bpm": 92,
            "weight": 0.028453,
            "prominence": 0,
            "window_index": 1
          },
          {
            "bpm": 138,
            "weight": 0.015324,
            "prominence": 0,
            "window_index": 1
          },
          {
            "bpm": 47,
            "weight": 0.047896,
            "prominence": 0,
            "window_index": 2
          },
          {
            "bpm": 127,
            "weight": 0.043078,
            "prominence": 0,
            "window_index": 2
          },
          {
            "bpm": 62,
            "weight": 0.041925,
            "prominence": 0,
            "window_index": 2
          },
          {
            "bpm": 175,
            "weight": 0.032911,
            "prominence": 0,
            "window_index": 2
          },
          {
            "bpm": 179,
            "weight": 0.032911,
            "prominence": 0,
            "window_index": 2
          },
          {
            "bpm": 94,
            "weight": 0.023437,
            "prominence": 0,
            "window_index": 2
          },
          {
            "bpm": 141,
            "weight": 0.020532,
            "prominence": 0,
            "window_index": 2
          },
          {
            "bpm": 92,
            "weight": 0.053474,
            "prominence": 0.1,
            "window_index": 3
          },
          {
            "bpm": 180,
            "weight": 0.040671,
            "prominence": 0,
            "window_index": 3
          },
          {
            "bpm": 184,
            "weight": 0.040671,
            "prominence": 0,
            "window_index": 3
          },
          {
            "bpm": 60,
            "weight": 0.037669,
            "prominence": 0,
            "window_index": 3
          },
          {
            "bpm": 64,
            "weight": 0.036106,
            "prominence": 0,
            "window_index": 3
          },
          {
            "bpm": 46,
            "weight": 0.027089,
            "prominence": 0,
            "window_index": 3
          },
          {
            "bpm": 92,
            "weight": 0.061508,
            "prominence": 0.1,
            "window_index": 4
          },
          {
            "bpm": 72,
            "weight": 0.051999,
            "prominence": 0.1,
            "window_index": 4
          },
          {
            "bpm": 47,
            "weight": 0.046997,
            "prominence": 0,
            "window_index": 4
          },
          {
            "bpm": 54,
            "weight": 0.045326,
            "prominence": 0,
            "window_index": 4
          },
          {
            "bpm": 133,
            "weight": 0.043887,
            "prominence": 0,
            "window_index": 4
          },
          {
            "bpm": 46,
            "weight": 0.034631,
            "prominence": 0,
            "window_index": 4
          },
          {
            "bpm": 184,
            "weight": 0.033671,
            "prominence": 0,
            "window_index": 4
          },
          {
            "bpm": 186,
            "weight": 0.019126,
            "prominence": 0,
            "window_index": 5
          },
          {
            "bpm": 190,
            "weight": 0.019126,
            "prominence": 0,
            "window_index": 5
          },
          {
            "bpm": 94,
            "weight": 0.018794,
            "prominence": 0,
            "window_index": 5
          },
          {
            "bpm": 194,
            "weight": 0.018792,
            "prominence": 0,
            "window_index": 5
          },
          {
            "bpm": 69,
            "weight": 0.017082,
            "prominence": 0,
            "window_index": 5
          },
          {
            "bpm": 93,
            "weight": 0.015329,
            "prominence": 0,
            "window_index": 5
          },
          {
            "bpm": 62,
            "weight": 0.013101,
            "prominence": 0,
            "window_index": 5
          }
        ],
        "prominence_score": 0.0601,
        "runner_up_margin": 0.4257,
        "window_agreement": 1,
        "confirmation_status": "CANDIDATE",
        "octave_alternatives": [
          47,
          186
        ],
        "primary_candidate_bpm": 93
      },
      "candidateBpms": [
        92,
        47,
        62,
        186,
        190,
        184,
        46,
        91
      ],
      "onsetEnvelope": [
        0.302988,
        0.354753,
        0.251768,
        0.373608,
        0.363177,
        0.443746,
        0.25877,
        0.620043,
        0.698713,
        0.669539,
        0.269379,
        0.353581,
        0.547696,
        0.429495,
        0.263642,
        0.40952,
        0.308241,
        0.387564,
        0.335766,
        0.50618,
        0.325901,
        0.296726,
        0.446956,
        0.552246,
        0.505689,
        0.308929,
        1,
        0.403917,
        0.454667,
        0.393788,
        0.341713,
        0.448193,
        0.441839,
        0.307036,
        0.364451,
        0.337474,
        0.49781,
        0.393157,
        0.919088,
        0.787361,
        0.279972,
        0.360497,
        0.470017,
        0.363245,
        0.454483,
        0.487412,
        0.385761,
        0.407068,
        0.693676,
        0.619205,
        0.24286,
        0.384607,
        0.379036,
        0.435326,
        0.39395,
        0.715611,
        0.379668,
        0.399455,
        0.412074,
        0.259467,
        0.485047,
        0.471355,
        0.414199,
        0.310387,
        0.347843,
        0.479035,
        0.324344,
        0.352424,
        0.213178,
        0.424546,
        0.486594,
        0.532088,
        0.552876,
        0.715135,
        0.268739,
        0.784029,
        0.958092,
        0.809097,
        0.254382,
        0.502264,
        0.466712,
        0.328058,
        0.343243,
        0.426106,
        0.374538,
        0.416206,
        0.20044,
        0.416842,
        0.356472,
        0.379535,
        0.368564,
        0.356489,
        0.552488,
        0.346469,
        0.473811,
        0.517565,
        0.461366,
        0.681428,
        0.286527,
        0.679885,
        0.302578,
        0.440377,
        0.190943,
        0.38749,
        0.445178,
        0.370403,
        0.393944,
        0.282034,
        0.361759,
        0.358882,
        0.299896,
        0.475063,
        0.297678,
        0.234197,
        0.407191,
        0.303402,
        0.284447,
        0.305446,
        0.262613,
        0.225058,
        0.327835,
        0.436064,
        0.279252,
        0.191004,
        0.041283,
        0.018617,
        0.00217,
        0.000046
      ],
      "alternateTempo": 47,
      "beatGridStatus": "not_determined",
      "candidateScores": [
        {
          "bpm": 92,
          "score": 0.22146
        },
        {
          "bpm": 47,
          "score": 0.215626
        },
        {
          "bpm": 62,
          "score": 0.211902
        },
        {
          "bpm": 186,
          "score": 0.208131
        },
        {
          "bpm": 190,
          "score": 0.208131
        },
        {
          "bpm": 184,
          "score": 0.199145
        },
        {
          "bpm": 46,
          "score": 0.18314
        }
      ],
      "windowConsensus": {
        "method": "deterministic_window_bootstrap",
        "winner": "92",
        "iterations": 1000,
        "windowCount": 6,
        "observedAgreement": 0.3333333333333333,
        "lowerAgreementBound": 0,
        "upperAgreementBound": 0.6666666666666666
      },
      "abstentionReason": "Tempo candidate prominence is too weak to support a reliable result.",
      "beatTimesSeconds": [],
      "tempoCandidateBpm": 93,
      "confirmationStatus": "CANDIDATE",
      "independentEstimator": {
        "bpm": 46.26,
        "score": 0.320902,
        "method": "low_frequency_energy_envelope_autocorrelation",
        "frameCount": 12408,
        "limitation": null
      },
      "downbeatGridAssumption": null,
      "downbeatCandidateTimesSeconds": []
    },
    "durationSeconds": 247.6157596371882,
    "loudnessRangeLu": 2.1,
    "tempoConfidence": 0.0601,
    "tonalResolution": {
      "mode": "minor",
      "tonic": "E",
      "method": "circle_of_fifths_audio_first_v1",
      "status": "PROVISIONAL",
      "candidates": [
        {
          "mode": "minor",
          "score": 1.202226,
          "tonic": "E",
          "margin": 0,
          "pitchClass": 4,
          "bootstrapShare": 0.492188,
          "windowAgreement": 0.125
        },
        {
          "mode": "minor",
          "score": 1.178488,
          "tonic": "B",
          "margin": 0.019746,
          "pitchClass": 11,
          "bootstrapShare": 0.292969,
          "windowAgreement": 0.3125
        },
        {
          "mode": "minor",
          "score": 1.15332,
          "tonic": "A",
          "margin": 0.04068,
          "pitchClass": 9,
          "bootstrapShare": 0.105469,
          "windowAgreement": 0.125
        },
        {
          "mode": "major",
          "score": 1.09407,
          "tonic": "A",
          "margin": 0.089963,
          "pitchClass": 9,
          "bootstrapShare": 0.109375,
          "windowAgreement": 0.1875
        },
        {
          "mode": "major",
          "score": 1.069498,
          "tonic": "D",
          "margin": 0.110402,
          "pitchClass": 2,
          "bootstrapShare": 0,
          "windowAgreement": 0
        }
      ],
      "thresholds": {
        "minWindows": 3,
        "minMeanSalience": 0.12,
        "minBootstrapShare": 0.8,
        "minRunnerUpMargin": 0.025,
        "minWindowAgreement": 0.7,
        "bootstrapIterations": 256,
        "relativePairAmbiguityMargin": 0.04,
        "adjacentFifthsAmbiguityMargin": 0.04
      },
      "reasonCodes": [
        "LOW_WINDOW_CONSENSUS",
        "LOW_BOOTSTRAP_CONSENSUS",
        "LOW_RUNNER_UP_MARGIN",
        "ADJACENT_FIFTHS_AMBIGUITY"
      ],
      "meanSalience": 0.24342,
      "bootstrapShare": 0.492188,
      "runnerUpMargin": 0.019746,
      "windowAgreement": 0.125,
      "validWindowCount": 16,
      "downbeatAnchorWindowCount": 0,
      "cadenceWeightedWindowCount": 0
    },
    "harmonicFeatures": {
      "key": null,
      "mode": null,
      "method": "fft_harmonic_chroma_ensemble",
      "status": "measured",
      "confidence": 0.07729653161584492,
      "limitation": "The tonal centre remains provisional. A stable window consensus was not reached across the analyzed audio segments. Resampled candidate rankings are not stable enough for confirmation. The leading candidate is too close to its runner-up. Adjacent Circle of Fifths candidates remain close.",
      "tuningCents": 12.482166638470662,
      "segmentChroma": [
        {
          "chroma": [
            0.028935,
            0.086248,
            0.023061,
            0.031377,
            0.163839,
            0.027385,
            0.021285,
            0.208664,
            0.016495,
            0.242451,
            0.027623,
            0.122637
          ],
          "endSeconds": 12,
          "winningKey": "E",
          "winningMode": "minor",
          "startSeconds": 0,
          "winningScore": 0.626707
        },
        {
          "chroma": [
            0.016569,
            0.067202,
            0.085018,
            0.038576,
            0.047464,
            0.050329,
            0.121804,
            0.144929,
            0.058516,
            0.19341,
            0.059668,
            0.116514
          ],
          "endSeconds": 30,
          "winningKey": "D",
          "winningMode": "major",
          "startSeconds": 18,
          "winningScore": 0.683079
        },
        {
          "chroma": [
            0.021129,
            0.11826,
            0.083781,
            0.030471,
            0.138944,
            0.030667,
            0.075398,
            0.133402,
            0.046153,
            0.138223,
            0.100946,
            0.082626
          ],
          "endSeconds": 42,
          "winningKey": "D",
          "winningMode": "major",
          "startSeconds": 30,
          "winningScore": 0.572571
        },
        {
          "chroma": [
            0.009707,
            0.098133,
            0.152783,
            0.047015,
            0.164986,
            0.010923,
            0.011805,
            0.068503,
            0.027759,
            0.162527,
            0.105966,
            0.139893
          ],
          "endSeconds": 60,
          "winningKey": "A",
          "winningMode": "major",
          "startSeconds": 48,
          "winningScore": 0.633833
        },
        {
          "chroma": [
            0.031523,
            0.075114,
            0.087862,
            0.048283,
            0.109518,
            0.029502,
            0.084459,
            0.050085,
            0.078988,
            0.164833,
            0.100291,
            0.139543
          ],
          "endSeconds": 78,
          "winningKey": "A",
          "winningMode": "major",
          "startSeconds": 66,
          "winningScore": 0.723605
        },
        {
          "chroma": [
            0.031426,
            0.084825,
            0.137425,
            0.084177,
            0.0771,
            0.044303,
            0.093098,
            0.159988,
            0.058239,
            0.122636,
            0.046258,
            0.060524
          ],
          "endSeconds": 90,
          "winningKey": "D",
          "winningMode": "major",
          "startSeconds": 78,
          "winningScore": 0.700821
        },
        {
          "chroma": [
            0.076112,
            0.167354,
            0.161364,
            0.054987,
            0.06966,
            0.030094,
            0.064569,
            0.056065,
            0.009012,
            0.109979,
            0.09573,
            0.105075
          ],
          "endSeconds": 108,
          "winningKey": "B",
          "winningMode": "minor",
          "startSeconds": 96,
          "winningScore": 0.503273
        },
        {
          "chroma": [
            0.010664,
            0.029432,
            0.140916,
            0.013068,
            0.083619,
            0.041955,
            0.026926,
            0.160864,
            0.067541,
            0.115736,
            0.055361,
            0.253919
          ],
          "endSeconds": 126,
          "winningKey": "G",
          "winningMode": "major",
          "startSeconds": 114,
          "winningScore": 0.680286
        },
        {
          "chroma": [
            0.05249,
            0.096203,
            0.056673,
            0.033715,
            0.141162,
            0.012751,
            0.053545,
            0.103557,
            0.043779,
            0.217135,
            0.108321,
            0.080668
          ],
          "endSeconds": 138,
          "winningKey": "A",
          "winningMode": "major",
          "startSeconds": 126,
          "winningScore": 0.603518
        },
        {
          "chroma": [
            0.028898,
            0.065332,
            0.067285,
            0.022886,
            0.143384,
            0.053914,
            0.142603,
            0.129193,
            0.092228,
            0.13472,
            0.0617,
            0.057857
          ],
          "endSeconds": 156,
          "winningKey": "D",
          "winningMode": "major",
          "startSeconds": 144,
          "winningScore": 0.586752
        },
        {
          "chroma": [
            0.031779,
            0.053925,
            0.057754,
            0.027523,
            0.093985,
            0.076954,
            0.073883,
            0.110808,
            0.074378,
            0.18459,
            0.118768,
            0.095652
          ],
          "endSeconds": 174,
          "winningKey": "D",
          "winningMode": "major",
          "startSeconds": 162,
          "winningScore": 0.40022
        },
        {
          "chroma": [
            0.027761,
            0.050619,
            0.067243,
            0.039956,
            0.163801,
            0.049228,
            0.06227,
            0.104339,
            0.057224,
            0.159365,
            0.091518,
            0.126675
          ],
          "endSeconds": 186,
          "winningKey": "E",
          "winningMode": "minor",
          "startSeconds": 174,
          "winningScore": 0.646231
        },
        {
          "chroma": [
            0.038839,
            0.005379,
            0.003245,
            0.003519,
            0.24137,
            0.004517,
            0.093332,
            0.318192,
            0.046556,
            0.092156,
            0.094924,
            0.057971
          ],
          "endSeconds": 204,
          "winningKey": "E",
          "winningMode": "minor",
          "startSeconds": 192,
          "winningScore": 0.656452
        },
        {
          "chroma": [
            0.029925,
            0.087419,
            0.060298,
            0.096443,
            0.182019,
            0.033198,
            0.124304,
            0.02085,
            0.046761,
            0.209857,
            0.07717,
            0.031756
          ],
          "endSeconds": 222,
          "winningKey": "A",
          "winningMode": "major",
          "startSeconds": 210,
          "winningScore": 0.701863
        },
        {
          "chroma": [
            0.043029,
            0.087822,
            0.091669,
            0.045571,
            0.107186,
            0.05737,
            0.033832,
            0.092323,
            0.056068,
            0.2432,
            0.079155,
            0.062775
          ],
          "endSeconds": 234,
          "winningKey": "A",
          "winningMode": "major",
          "startSeconds": 222,
          "winningScore": 0.583124
        },
        {
          "chroma": [
            0.018929,
            0.100752,
            0.0473,
            0.105875,
            0.094711,
            0.018952,
            0.052157,
            0.079394,
            0.024924,
            0.2699,
            0.155692,
            0.031413
          ],
          "endSeconds": 247.6158,
          "winningKey": "A",
          "winningMode": "major",
          "startSeconds": 235.6158,
          "winningScore": 0.404117
        }
      ],
      "topCandidates": [
        {
          "key": "E",
          "mode": "minor",
          "score": 1.202226
        },
        {
          "key": "B",
          "mode": "minor",
          "score": 1.178488
        },
        {
          "key": "A",
          "mode": "minor",
          "score": 1.15332
        },
        {
          "key": "A",
          "mode": "major",
          "score": 1.09407
        },
        {
          "key": "D",
          "mode": "major",
          "score": 1.069498
        }
      ],
      "analysisWindows": 16,
      "tonalResolution": {
        "mode": "minor",
        "tonic": "E",
        "method": "circle_of_fifths_audio_first_v1",
        "status": "PROVISIONAL",
        "candidates": [
          {
            "mode": "minor",
            "score": 1.202226,
            "tonic": "E",
            "margin": 0,
            "pitchClass": 4,
            "bootstrapShare": 0.492188,
            "windowAgreement": 0.125
          },
          {
            "mode": "minor",
            "score": 1.178488,
            "tonic": "B",
            "margin": 0.019746,
            "pitchClass": 11,
            "bootstrapShare": 0.292969,
            "windowAgreement": 0.3125
          },
          {
            "mode": "minor",
            "score": 1.15332,
            "tonic": "A",
            "margin": 0.04068,
            "pitchClass": 9,
            "bootstrapShare": 0.105469,
            "windowAgreement": 0.125
          },
          {
            "mode": "major",
            "score": 1.09407,
            "tonic": "A",
            "margin": 0.089963,
            "pitchClass": 9,
            "bootstrapShare": 0.109375,
            "windowAgreement": 0.1875
          },
          {
            "mode": "major",
            "score": 1.069498,
            "tonic": "D",
            "margin": 0.110402,
            "pitchClass": 2,
            "bootstrapShare": 0,
            "windowAgreement": 0
          }
        ],
        "thresholds": {
          "minWindows": 3,
          "minMeanSalience": 0.12,
          "minBootstrapShare": 0.8,
          "minRunnerUpMargin": 0.025,
          "minWindowAgreement": 0.7,
          "bootstrapIterations": 256,
          "relativePairAmbiguityMargin": 0.04,
          "adjacentFifthsAmbiguityMargin": 0.04
        },
        "reasonCodes": [
          "LOW_WINDOW_CONSENSUS",
          "LOW_BOOTSTRAP_CONSENSUS",
          "LOW_RUNNER_UP_MARGIN",
          "ADJACENT_FIFTHS_AMBIGUITY"
        ],
        "meanSalience": 0.24342,
        "bootstrapShare": 0.492188,
        "runnerUpMargin": 0.019746,
        "windowAgreement": 0.125,
        "validWindowCount": 16,
        "downbeatAnchorWindowCount": 0,
        "cadenceWeightedWindowCount": 0
      },
      "windowConsensus": {
        "method": "deterministic_window_bootstrap",
        "winner": "A:major",
        "iterations": 1000,
        "windowCount": 16,
        "observedAgreement": 0.375,
        "lowerAgreementBound": 0.125,
        "upperAgreementBound": 0.625
      },
      "resolutionStatus": "PROVISIONAL",
      "segmentAgreement": 0.125,
      "fftButterflyCount": 9363456,
      "confidenceSemantics": "heuristic_score_diagnostic_not_calibrated_probability",
      "independentEstimator": {
        "key": "A",
        "mode": "major",
        "score": 0.699068,
        "margin": 0.121337,
        "method": "goertzel_pitch_frequency_bank",
        "limitation": null,
        "analyzedPitchCount": 13
      },
      "tuningEvidenceWindows": 16,
      "relativeMajorMinorAmbiguity": false,
      "independentEstimatorDisagrees": false
    },
    "zeroCrossingRate": 0.09864749082679874,
    "spectralRolloffHz": 2930.6689453125,
    "tempoCandidateBpm": 93,
    "spectralCentroidHz": 1227.293586990822,
    "genreClassification": {
      "model": {
        "status": "disabled",
        "predictions": []
      },
      "genres": [
        {
          "id": "pop",
          "label": "Pop",
          "sources": [
            "apple_music"
          ],
          "confidence": 1
        }
      ],
      "method": "weighted_provider_evidence_with_limited_tempo_prior",
      "evidence": {
        "tempoUsed": false,
        "providerCount": 1,
        "providerWeightShare": 1,
        "tempoContributionCap": 0.15
      },
      "abstained": false,
      "sceneTags": [],
      "confidence": 1,
      "regionTags": [],
      "primaryGenre": "Pop",
      "unmappedTags": [],
      "adjacentLanes": [
        "R&B",
        "Hip-Hop",
        "House"
      ],
      "taxonomyVersion": "2026.2"
    },
    "keySegmentAgreement": 0.125,
    "spectralBandwidthHz": 1439.4767119147712,
    "tuningEvidenceWindows": 16,
    "acousticFeatureProfile": {
      "status": "measured",
      "provenance": {
        "downmix": "arithmetic_mean",
        "channels": 2,
        "algorithm": "reson8-windowed-radix2-fft",
        "measuredAt": "2026-12-01T11:03:21.132Z",
        "aggregation": "median_and_percentiles",
        "windowCount": 128,
        "featureVersion": "acoustic-profile-v1",
        "hopSizeSamples": 1024,
        "durationSeconds": 247.61578231292518,
        "sourceEndSeconds": 247.61578231292518,
        "maxWindowsApplied": true,
        "sourceAudioSha256": "4375502035a250f3de48cc71bce0e54659acf9058cba3d2de0ffaf820190bd4f",
        "windowSizeSamples": 2048,
        "analysisResampling": "block_average_antialias",
        "sourceSampleRateHz": 44100,
        "sourceStartSeconds": 0,
        "analysisSampleRateHz": 11025
      },
      "descriptors": {
        "rmsDbfs": {
          "p10": -25.6331234667149,
          "p90": -15.941664082752727,
          "unit": "dBFS",
          "median": -19.15923960748789,
          "method": "windowed_pcm_rms"
        },
        "peakDbfs": {
          "p10": -14.164832932698832,
          "p90": -5.464692664303228,
          "unit": "dBFS",
          "median": -9.094707326547542,
          "method": "windowed_pcm_peak"
        },
        "spectralFlux": {
          "p10": 0.2870542897467449,
          "p90": 0.6960514711261299,
          "unit": "ratio",
          "median": 0.5068232563107509,
          "method": "positive_spectral_flux"
        },
        "crestFactorDb": {
          "p10": 8.52606127159073,
          "p90": 12.168518233443129,
          "unit": "dB",
          "median": 10.278167127881863,
          "method": "peak_to_rms"
        },
        "spectralFlatness": {
          "p10": 0.28573570760839356,
          "p90": 0.5443773636062459,
          "unit": "ratio",
          "median": 0.4098120240384169,
          "method": "geometric_to_arithmetic_spectral_mean"
        },
        "zeroCrossingRate": {
          "p10": 0.04528578407425501,
          "p90": 0.168685881778212,
          "unit": "ratio",
          "median": 0.09623839765510503,
          "method": "pcm_zero_crossing_rate"
        },
        "lowBandEnergyRatio": {
          "p10": 0.1441560517612689,
          "p90": 0.8781145842337175,
          "unit": "ratio",
          "median": 0.6201701646170827,
          "method": "fft_band_power_ratio_20_250_hz"
        },
        "midBandEnergyRatio": {
          "p10": 0.10486629325761809,
          "p90": 0.8116179792828676,
          "unit": "ratio",
          "median": 0.3586175053810264,
          "method": "fft_band_power_ratio_250_4000_hz"
        },
        "spectralCentroidHz": {
          "p10": 934.8601537518488,
          "p90": 1760.893145438363,
          "unit": "Hz",
          "median": 1333.114725164198,
          "method": "hann_window_radix2_fft"
        },
        "highBandEnergyRatio": {
          "p10": 0.0011408230139056776,
          "p90": 0.025124130898399787,
          "unit": "ratio",
          "median": 0.005816955016776934,
          "method": "fft_band_power_ratio_4000_hz_to_nyquist"
        },
        "spectralBandwidthHz": {
          "p10": 1290.218559083988,
          "p90": 1742.9349200320576,
          "unit": "Hz",
          "median": 1522.5032497230113,
          "method": "hann_window_radix2_fft"
        },
        "spectralRolloff85Hz": {
          "p10": 2081.722412109375,
          "p90": 4138.143310546875,
          "unit": "Hz",
          "median": 3329.571533203125,
          "method": "hann_window_radix2_fft"
        }
      },
      "predictions": {
        "mood": {
          "labels": [
            "driving",
            "dark"
          ],
          "method": "audio_feature_heuristics_v1",
          "scores": {
            "calm": 20,
            "dark": 78,
            "warm": 46,
            "tense": 68,
            "bright": 22,
            "driving": 83
          },
          "status": "provisional",
          "probability": null
        },
        "energy": {
          "label": "high",
          "score": 69,
          "method": "audio_feature_heuristics_v1",
          "status": "provisional",
          "probability": null
        }
      },
      "schemaVersion": "1.0.0",
      "windowSummaries": [
        {
          "rmsDbfs": -240,
          "endSeconds": 0.18575963718820862,
          "startSeconds": 0,
          "spectralFlatness": 0,
          "spectralCentroidHz": 0
        },
        {
          "rmsDbfs": -21.933490865755513,
          "endSeconds": 2.136235827664399,
          "startSeconds": 1.9504761904761905,
          "spectralFlatness": 0.31893823823618883,
          "spectralCentroidHz": 1138.8874763290717
        },
        {
          "rmsDbfs": -19.927345142250783,
          "endSeconds": 4.08671201814059,
          "startSeconds": 3.900952380952381,
          "spectralFlatness": 0.2997201474203715,
          "spectralCentroidHz": 1057.0986260608654
        },
        {
          "rmsDbfs": -17.23107886412521,
          "endSeconds": 6.03718820861678,
          "startSeconds": 5.851428571428571,
          "spectralFlatness": 0.35040453760058277,
          "spectralCentroidHz": 949.4264718123098
        },
        {
          "rmsDbfs": -18.80660846041065,
          "endSeconds": 7.987664399092971,
          "startSeconds": 7.801904761904762,
          "spectralFlatness": 0.351741140934622,
          "spectralCentroidHz": 1160.385099675465
        },
        {
          "rmsDbfs": -19.803827410619004,
          "endSeconds": 9.93814058956916,
          "startSeconds": 9.752380952380953,
          "spectralFlatness": 0.3936009894723725,
          "spectralCentroidHz": 1109.664028644375
        },
        {
          "rmsDbfs": -17.771693472276397,
          "endSeconds": 11.888616780045352,
          "startSeconds": 11.702857142857143,
          "spectralFlatness": 0.38155382625925877,
          "spectralCentroidHz": 1123.0800049015688
        },
        {
          "rmsDbfs": -21.519103292686033,
          "endSeconds": 13.839092970521541,
          "startSeconds": 13.653333333333334,
          "spectralFlatness": 0.3958058641535206,
          "spectralCentroidHz": 1128.3791896643525
        },
        {
          "rmsDbfs": -20.273067719656463,
          "endSeconds": 15.789569160997733,
          "startSeconds": 15.603809523809524,
          "spectralFlatness": 0.36611807061438073,
          "spectralCentroidHz": 1100.1220422315962
        },
        {
          "rmsDbfs": -21.96944221008094,
          "endSeconds": 17.740045351473924,
          "startSeconds": 17.554285714285715,
          "spectralFlatness": 0.4429236181253225,
          "spectralCentroidHz": 1479.9358263813583
        },
        {
          "rmsDbfs": -20.126115632409256,
          "endSeconds": 19.690521541950112,
          "startSeconds": 19.504761904761907,
          "spectralFlatness": 0.453549917001604,
          "spectralCentroidHz": 1354.0779718702138
        },
        {
          "rmsDbfs": -17.722353724473688,
          "endSeconds": 21.640997732426303,
          "startSeconds": 21.455238095238094,
          "spectralFlatness": 0.2616801437467909,
          "spectralCentroidHz": 908.8085576398634
        },
        {
          "rmsDbfs": -17.842535442375112,
          "endSeconds": 23.591473922902495,
          "startSeconds": 23.405714285714286,
          "spectralFlatness": 0.5126351638574659,
          "spectralCentroidHz": 3089.535829154849
        },
        {
          "rmsDbfs": -16.86031894052252,
          "endSeconds": 25.541950113378686,
          "startSeconds": 25.356190476190477,
          "spectralFlatness": 0.1719785579732167,
          "spectralCentroidHz": 588.8905599550582
        },
        {
          "rmsDbfs": -19.33652631196374,
          "endSeconds": 27.492426303854874,
          "startSeconds": 27.30666666666667,
          "spectralFlatness": 0.5204974470592835,
          "spectralCentroidHz": 2432.2665539206055
        },
        {
          "rmsDbfs": -19.152235237964216,
          "endSeconds": 29.442902494331065,
          "startSeconds": 29.257142857142856,
          "spectralFlatness": 0.41636788445785505,
          "spectralCentroidHz": 1429.6501728693881
        },
        {
          "rmsDbfs": -19.07319292719608,
          "endSeconds": 31.30049886621315,
          "startSeconds": 31.114739229024945,
          "spectralFlatness": 0.28919386201916253,
          "spectralCentroidHz": 922.554964875713
        },
        {
          "rmsDbfs": -18.23055637968554,
          "endSeconds": 33.25097505668934,
          "startSeconds": 33.065215419501136,
          "spectralFlatness": 0.42315983346835345,
          "spectralCentroidHz": 1339.7006332684057
        },
        {
          "rmsDbfs": -21.459570593863123,
          "endSeconds": 35.20145124716553,
          "startSeconds": 35.015691609977324,
          "spectralFlatness": 0.33570704307614935,
          "spectralCentroidHz": 1106.0692382953864
        },
        {
          "rmsDbfs": -16.483789491610693,
          "endSeconds": 37.151927437641724,
          "startSeconds": 36.96616780045351,
          "spectralFlatness": 0.1870837292531912,
          "spectralCentroidHz": 642.4370458044835
        },
        {
          "rmsDbfs": -17.800085674748598,
          "endSeconds": 39.10240362811791,
          "startSeconds": 38.91664399092971,
          "spectralFlatness": 0.25163397344975363,
          "spectralCentroidHz": 848.180415447007
        },
        {
          "rmsDbfs": -17.571239463114743,
          "endSeconds": 41.05287981859411,
          "startSeconds": 40.867120181405895,
          "spectralFlatness": 0.27578697204248814,
          "spectralCentroidHz": 902.5543305986088
        },
        {
          "rmsDbfs": -19.73673325632162,
          "endSeconds": 43.003356009070295,
          "startSeconds": 42.81759637188209,
          "spectralFlatness": 0.40133446323624006,
          "spectralCentroidHz": 1241.0483557471089
        },
        {
          "rmsDbfs": -24.814217281377378,
          "endSeconds": 44.95383219954648,
          "startSeconds": 44.76807256235828,
          "spectralFlatness": 0.3638000497426478,
          "spectralCentroidHz": 1012.7103766537922
        },
        {
          "rmsDbfs": -19.632373764156384,
          "endSeconds": 46.90430839002268,
          "startSeconds": 46.718548752834465,
          "spectralFlatness": 0.34459385777898,
          "spectralCentroidHz": 935.51543842257
        },
        {
          "rmsDbfs": -17.730648930784547,
          "endSeconds": 48.854784580498865,
          "startSeconds": 48.66902494331066,
          "spectralFlatness": 0.4440502055528975,
          "spectralCentroidHz": 1723.2264052236217
        },
        {
          "rmsDbfs": -18.44458471586272,
          "endSeconds": 50.80526077097505,
          "startSeconds": 50.61950113378685,
          "spectralFlatness": 0.4076803413103599,
          "spectralCentroidHz": 1343.4304260672616
        },
        {
          "rmsDbfs": -18.186807634001063,
          "endSeconds": 52.75573696145125,
          "startSeconds": 52.569977324263036,
          "spectralFlatness": 0.3294503501729656,
          "spectralCentroidHz": 1095.620371247915
        },
        {
          "rmsDbfs": -30.058191435826565,
          "endSeconds": 54.706213151927436,
          "startSeconds": 54.52045351473923,
          "spectralFlatness": 0.5050676245413586,
          "spectralCentroidHz": 1586.918351931954
        },
        {
          "rmsDbfs": -16.619794356557726,
          "endSeconds": 56.65668934240363,
          "startSeconds": 56.47092970521542,
          "spectralFlatness": 0.3639041758748638,
          "spectralCentroidHz": 1240.4647659332559
        },
        {
          "rmsDbfs": -23.755299238196834,
          "endSeconds": 58.60716553287982,
          "startSeconds": 58.42140589569161,
          "spectralFlatness": 0.4442251139739016,
          "spectralCentroidHz": 1616.9883288349627
        },
        {
          "rmsDbfs": -16.800743545273154,
          "endSeconds": 60.55764172335601,
          "startSeconds": 60.3718820861678,
          "spectralFlatness": 0.5067088469398767,
          "spectralCentroidHz": 1524.3233719061552
        },
        {
          "rmsDbfs": -18.66740163608208,
          "endSeconds": 62.5081179138322,
          "startSeconds": 62.32235827664399,
          "spectralFlatness": 0.5260910847766382,
          "spectralCentroidHz": 2173.0916907142328
        },
        {
          "rmsDbfs": -17.0173731292408,
          "endSeconds": 64.45859410430839,
          "startSeconds": 64.27283446712018,
          "spectralFlatness": 0.5465676356809215,
          "spectralCentroidHz": 1556.3744843707036
        },
        {
          "rmsDbfs": -19.517568457962035,
          "endSeconds": 66.40907029478458,
          "startSeconds": 66.22331065759637,
          "spectralFlatness": 0.42933826480011195,
          "spectralCentroidHz": 1264.490875041641
        },
        {
          "rmsDbfs": -14.183405797025095,
          "endSeconds": 68.35954648526076,
          "startSeconds": 68.17378684807257,
          "spectralFlatness": 0.3651124236096625,
          "spectralCentroidHz": 936.5598331749995
        },
        {
          "rmsDbfs": -24.675665083028907,
          "endSeconds": 70.31002267573696,
          "startSeconds": 70.12426303854875,
          "spectralFlatness": 0.5294926837890072,
          "spectralCentroidHz": 1585.6499743413613
        },
        {
          "rmsDbfs": -15.174628249734239,
          "endSeconds": 72.26049886621315,
          "startSeconds": 72.07473922902494,
          "spectralFlatness": 0.443925563368592,
          "spectralCentroidHz": 1291.687504141836
        },
        {
          "rmsDbfs": -20.167401946607818,
          "endSeconds": 74.21097505668934,
          "startSeconds": 74.02521541950114,
          "spectralFlatness": 0.48756930313009755,
          "spectralCentroidHz": 1793.7222000560632
        },
        {
          "rmsDbfs": -16.604902368923756,
          "endSeconds": 76.16145124716553,
          "startSeconds": 75.97569160997732,
          "spectralFlatness": 0.27547485020912726,
          "spectralCentroidHz": 807.4982807614675
        },
        {
          "rmsDbfs": -19.166243977011565,
          "endSeconds": 78.11192743764173,
          "startSeconds": 77.92616780045351,
          "spectralFlatness": 0.287982106307473,
          "spectralCentroidHz": 938.7695535799841
        },
        {
          "rmsDbfs": -14.267729563188379,
          "endSeconds": 80.06240362811792,
          "startSeconds": 79.87664399092971,
          "spectralFlatness": 0.44703612293739536,
          "spectralCentroidHz": 1574.827295413674
        },
        {
          "rmsDbfs": -18.041567387378876,
          "endSeconds": 82.0128798185941,
          "startSeconds": 81.8271201814059,
          "spectralFlatness": 0.4574006801606346,
          "spectralCentroidHz": 1431.9666590978907
        },
        {
          "rmsDbfs": -16.833500844827412,
          "endSeconds": 83.9633560090703,
          "startSeconds": 83.77759637188208,
          "spectralFlatness": 0.3584239027522553,
          "spectralCentroidHz": 1329.7990205396509
        },
        {
          "rmsDbfs": -22.328665100705347,
          "endSeconds": 85.91383219954649,
          "startSeconds": 85.72807256235828,
          "spectralFlatness": 0.5511090772283707,
          "spectralCentroidHz": 1644.6486255311686
        },
        {
          "rmsDbfs": -19.2093225380027,
          "endSeconds": 87.86430839002267,
          "startSeconds": 87.67854875283447,
          "spectralFlatness": 0.45493410389970407,
          "spectralCentroidHz": 1736.008041306928
        },
        {
          "rmsDbfs": -18.97130524907356,
          "endSeconds": 89.81478458049887,
          "startSeconds": 89.62902494331065,
          "spectralFlatness": 0.4590983284607517,
          "spectralCentroidHz": 1428.933893440644
        },
        {
          "rmsDbfs": -18.07335792625224,
          "endSeconds": 91.76526077097506,
          "startSeconds": 91.57950113378685,
          "spectralFlatness": 0.5202407175327325,
          "spectralCentroidHz": 1691.4919482634275
        },
        {
          "rmsDbfs": -17.27153771538537,
          "endSeconds": 93.62285714285714,
          "startSeconds": 93.43709750566893,
          "spectralFlatness": 0.5490835936480107,
          "spectralCentroidHz": 2470.686465276832
        },
        {
          "rmsDbfs": -22.27355778731411,
          "endSeconds": 95.57333333333334,
          "startSeconds": 95.38757369614513,
          "spectralFlatness": 0.6007558331344334,
          "spectralCentroidHz": 1826.2888570586254
        },
        {
          "rmsDbfs": -19.026613924995946,
          "endSeconds": 97.52380952380952,
          "startSeconds": 97.33804988662132,
          "spectralFlatness": 0.43008098697854674,
          "spectralCentroidHz": 1284.1376461136842
        },
        {
          "rmsDbfs": -19.807216648567383,
          "endSeconds": 99.47428571428571,
          "startSeconds": 99.2885260770975,
          "spectralFlatness": 0.42198422150210846,
          "spectralCentroidHz": 1298.268884122253
        },
        {
          "rmsDbfs": -25.49608689262243,
          "endSeconds": 101.42476190476191,
          "startSeconds": 101.2390022675737,
          "spectralFlatness": 0.37781754179275673,
          "spectralCentroidHz": 1161.9078317803005
        },
        {
          "rmsDbfs": -19.151605149306942,
          "endSeconds": 103.37523809523809,
          "startSeconds": 103.18947845804989,
          "spectralFlatness": 0.3796592683505772,
          "spectralCentroidHz": 1190.5582482060895
        },
        {
          "rmsDbfs": -24.582640309346782,
          "endSeconds": 105.32571428571428,
          "startSeconds": 105.13995464852607,
          "spectralFlatness": 0.5050457269729696,
          "spectralCentroidHz": 1775.9502181980963
        },
        {
          "rmsDbfs": -15.304674351465316,
          "endSeconds": 107.27619047619048,
          "startSeconds": 107.09043083900227,
          "spectralFlatness": 0.3970566169603535,
          "spectralCentroidHz": 1475.8992640412828
        },
        {
          "rmsDbfs": -16.805667787928012,
          "endSeconds": 109.22666666666667,
          "startSeconds": 109.04090702947846,
          "spectralFlatness": 0.41817030235977426,
          "spectralCentroidHz": 1331.998995943574
        },
        {
          "rmsDbfs": -28.097738553608117,
          "endSeconds": 111.17714285714285,
          "startSeconds": 110.99138321995464,
          "spectralFlatness": 0.5632910941871896,
          "spectralCentroidHz": 1734.4631885052513
        },
        {
          "rmsDbfs": -15.943527600789693,
          "endSeconds": 113.12761904761905,
          "startSeconds": 112.94185941043084,
          "spectralFlatness": 0.29281079596786586,
          "spectralCentroidHz": 930.4230027942922
        },
        {
          "rmsDbfs": -19.02171608545968,
          "endSeconds": 115.07809523809524,
          "startSeconds": 114.89233560090703,
          "spectralFlatness": 0.414215293997411,
          "spectralCentroidHz": 1281.8010693784622
        },
        {
          "rmsDbfs": -21.14423254086961,
          "endSeconds": 117.02857142857142,
          "startSeconds": 116.84281179138323,
          "spectralFlatness": 0.529675683270708,
          "spectralCentroidHz": 1586.2429567820375
        },
        {
          "rmsDbfs": -22.883870838045954,
          "endSeconds": 118.97904761904762,
          "startSeconds": 118.79328798185941,
          "spectralFlatness": 0.3699834584220652,
          "spectralCentroidHz": 1109.0001053458216
        },
        {
          "rmsDbfs": -20.36762519435448,
          "endSeconds": 120.92952380952381,
          "startSeconds": 120.7437641723356,
          "spectralFlatness": 0.3392401023310888,
          "spectralCentroidHz": 1030.8969740594382
        },
        {
          "rmsDbfs": -20.634567358654152,
          "endSeconds": 122.88,
          "startSeconds": 122.6942403628118,
          "spectralFlatness": 0.3279890417941044,
          "spectralCentroidHz": 1155.6735914460223
        },
        {
          "rmsDbfs": -19.814452411989343,
          "endSeconds": 124.83047619047619,
          "startSeconds": 124.64471655328798,
          "spectralFlatness": 0.31263794035283843,
          "spectralCentroidHz": 933.3311561868326
        },
        {
          "rmsDbfs": -18.495964545448956,
          "endSeconds": 126.78095238095239,
          "startSeconds": 126.59519274376417,
          "spectralFlatness": 0.27471872057196745,
          "spectralCentroidHz": 1027.754702915426
        },
        {
          "rmsDbfs": -17.50381519722305,
          "endSeconds": 128.73142857142858,
          "startSeconds": 128.54566893424035,
          "spectralFlatness": 0.3210546104802764,
          "spectralCentroidHz": 1076.0803002553976
        },
        {
          "rmsDbfs": -17.71789617700614,
          "endSeconds": 130.68190476190478,
          "startSeconds": 130.49614512471655,
          "spectralFlatness": 0.27728110206535284,
          "spectralCentroidHz": 1020.3078102845915
        },
        {
          "rmsDbfs": -17.700695405332716,
          "endSeconds": 132.63238095238094,
          "startSeconds": 132.44662131519274,
          "spectralFlatness": 0.28049411064387486,
          "spectralCentroidHz": 1257.547777819945
        },
        {
          "rmsDbfs": -17.529871848132377,
          "endSeconds": 134.58285714285714,
          "startSeconds": 134.39709750566894,
          "spectralFlatness": 0.27851552864358914,
          "spectralCentroidHz": 1016.878842644805
        },
        {
          "rmsDbfs": -16.693912590535568,
          "endSeconds": 136.53333333333333,
          "startSeconds": 136.34757369614513,
          "spectralFlatness": 0.4018381047532911,
          "spectralCentroidHz": 1410.412247240962
        },
        {
          "rmsDbfs": -19.039681992533943,
          "endSeconds": 138.48380952380953,
          "startSeconds": 138.29804988662133,
          "spectralFlatness": 0.6092471634060991,
          "spectralCentroidHz": 1743.353473627125
        },
        {
          "rmsDbfs": -19.58789611392048,
          "endSeconds": 140.43428571428572,
          "startSeconds": 140.2485260770975,
          "spectralFlatness": 0.41901546152245916,
          "spectralCentroidHz": 1409.9387588277693
        },
        {
          "rmsDbfs": -20.659646305528106,
          "endSeconds": 142.38476190476192,
          "startSeconds": 142.1990022675737,
          "spectralFlatness": 0.47556994865685087,
          "spectralCentroidHz": 1685.8475536172791
        },
        {
          "rmsDbfs": -18.111946926495254,
          "endSeconds": 144.33523809523808,
          "startSeconds": 144.14947845804988,
          "spectralFlatness": 0.4055506026516493,
          "spectralCentroidHz": 1250.2572118964047
        },
        {
          "rmsDbfs": -18.460634551726145,
          "endSeconds": 146.28571428571428,
          "startSeconds": 146.09995464852608,
          "spectralFlatness": 0.5122731935880636,
          "spectralCentroidHz": 1911.1984799824843
        },
        {
          "rmsDbfs": -21.04617769055716,
          "endSeconds": 148.23619047619047,
          "startSeconds": 148.05043083900227,
          "spectralFlatness": 0.35912208513594335,
          "spectralCentroidHz": 1067.600506837133
        },
        {
          "rmsDbfs": -22.729684893863002,
          "endSeconds": 150.18666666666667,
          "startSeconds": 150.00090702947847,
          "spectralFlatness": 0.3019640820628954,
          "spectralCentroidHz": 848.3645065764807
        },
        {
          "rmsDbfs": -14.824000798151395,
          "endSeconds": 152.13714285714286,
          "startSeconds": 151.95138321995464,
          "spectralFlatness": 0.2798314335301863,
          "spectralCentroidHz": 1229.0806245590338
        },
        {
          "rmsDbfs": -17.10968895417785,
          "endSeconds": 154.08761904761906,
          "startSeconds": 153.90185941043083,
          "spectralFlatness": 0.39585584554169084,
          "spectralCentroidHz": 1430.8142560806175
        },
        {
          "rmsDbfs": -18.331629308739995,
          "endSeconds": 155.94521541950112,
          "startSeconds": 155.75945578231293,
          "spectralFlatness": 0.3009425899555372,
          "spectralCentroidHz": 868.8246755987701
        },
        {
          "rmsDbfs": -26.268097108355132,
          "endSeconds": 157.89569160997732,
          "startSeconds": 157.70993197278912,
          "spectralFlatness": 0.5552215569359571,
          "spectralCentroidHz": 1716.7577511323238
        },
        {
          "rmsDbfs": -19.266082070421866,
          "endSeconds": 159.84616780045351,
          "startSeconds": 159.66040816326532,
          "spectralFlatness": 0.39684409726062747,
          "spectralCentroidHz": 1181.531578664529
        },
        {
          "rmsDbfs": -25.952875472930664,
          "endSeconds": 161.7966439909297,
          "startSeconds": 161.61088435374148,
          "spectralFlatness": 0.5352832688062803,
          "spectralCentroidHz": 1760.3668726771707
        },
        {
          "rmsDbfs": -21.642864659983783,
          "endSeconds": 163.7471201814059,
          "startSeconds": 163.56136054421768,
          "spectralFlatness": 0.5412501676182906,
          "spectralCentroidHz": 2153.3719178914107
        },
        {
          "rmsDbfs": -17.753665021906695,
          "endSeconds": 165.6975963718821,
          "startSeconds": 165.51183673469387,
          "spectralFlatness": 0.5679788169773207,
          "spectralCentroidHz": 2335.1022025203292
        },
        {
          "rmsDbfs": -16.312465767062413,
          "endSeconds": 167.64807256235827,
          "startSeconds": 167.46231292517007,
          "spectralFlatness": 0.5358076459880492,
          "spectralCentroidHz": 1621.9781082784682
        },
        {
          "rmsDbfs": -20.18895239601889,
          "endSeconds": 169.59854875283446,
          "startSeconds": 169.41278911564626,
          "spectralFlatness": 0.3445660145085803,
          "spectralCentroidHz": 1422.2393987514026
        },
        {
          "rmsDbfs": -15.435554869052627,
          "endSeconds": 171.54902494331066,
          "startSeconds": 171.36326530612246,
          "spectralFlatness": 0.41632983468526186,
          "spectralCentroidHz": 1062.477603422088
        },
        {
          "rmsDbfs": -26.06869453513173,
          "endSeconds": 173.49950113378685,
          "startSeconds": 173.31374149659865,
          "spectralFlatness": 0.5509884362438917,
          "spectralCentroidHz": 1610.0144740158412
        },
        {
          "rmsDbfs": -15.427283800048349,
          "endSeconds": 175.44997732426305,
          "startSeconds": 175.26421768707482,
          "spectralFlatness": 0.4392530820758265,
          "spectralCentroidHz": 1292.0431220130358
        },
        {
          "rmsDbfs": -22.0259752050157,
          "endSeconds": 177.40045351473924,
          "startSeconds": 177.214693877551,
          "spectralFlatness": 0.565878765710807,
          "spectralCentroidHz": 1621.1081196958883
        },
        {
          "rmsDbfs": -14.680693662653345,
          "endSeconds": 179.3509297052154,
          "startSeconds": 179.1651700680272,
          "spectralFlatness": 0.44274051241086615,
          "spectralCentroidHz": 1352.9279879007556
        },
        {
          "rmsDbfs": -17.569704850509247,
          "endSeconds": 181.3014058956916,
          "startSeconds": 181.1156462585034,
          "spectralFlatness": 0.4180326903294896,
          "spectralCentroidHz": 1215.4884266814931
        },
        {
          "rmsDbfs": -14.869462591266121,
          "endSeconds": 183.2518820861678,
          "startSeconds": 183.0661224489796,
          "spectralFlatness": 0.47603178685320735,
          "spectralCentroidHz": 1402.9528702165196
        },
        {
          "rmsDbfs": -18.14497934136582,
          "endSeconds": 185.202358276644,
          "startSeconds": 185.0165986394558,
          "spectralFlatness": 0.49788208332652545,
          "spectralCentroidHz": 1479.5164543835426
        },
        {
          "rmsDbfs": -13.960574877551114,
          "endSeconds": 187.1528344671202,
          "startSeconds": 186.96707482993196,
          "spectralFlatness": 0.40733047069145784,
          "spectralCentroidHz": 1161.3147552629605
        },
        {
          "rmsDbfs": -16.882816018911523,
          "endSeconds": 189.10331065759638,
          "startSeconds": 188.91755102040815,
          "spectralFlatness": 0.5472858622626761,
          "spectralCentroidHz": 1762.1211152144783
        },
        {
          "rmsDbfs": -15.307140527923595,
          "endSeconds": 191.05378684807258,
          "startSeconds": 190.86802721088435,
          "spectralFlatness": 0.372364419097391,
          "spectralCentroidHz": 1156.2211660951637
        },
        {
          "rmsDbfs": -16.82383888538199,
          "endSeconds": 193.00426303854874,
          "startSeconds": 192.81850340136054,
          "spectralFlatness": 0.381535753381938,
          "spectralCentroidHz": 1652.8249191682548
        },
        {
          "rmsDbfs": -21.71197868178957,
          "endSeconds": 194.95473922902494,
          "startSeconds": 194.76897959183674,
          "spectralFlatness": 0.4377307286937611,
          "spectralCentroidHz": 1626.3528896457356
        },
        {
          "rmsDbfs": -20.34654767162226,
          "endSeconds": 196.90521541950113,
          "startSeconds": 196.71945578231293,
          "spectralFlatness": 0.35136703273421255,
          "spectralCentroidHz": 984.7499963024251
        },
        {
          "rmsDbfs": -27.5230295332617,
          "endSeconds": 198.85569160997733,
          "startSeconds": 198.66993197278913,
          "spectralFlatness": 0.6070145925347871,
          "spectralCentroidHz": 1850.8266498894768
        },
        {
          "rmsDbfs": -18.90968221850286,
          "endSeconds": 200.80616780045352,
          "startSeconds": 200.6204081632653,
          "spectralFlatness": 0.3410283002788394,
          "spectralCentroidHz": 1620.2787660200768
        },
        {
          "rmsDbfs": -19.848363502368553,
          "endSeconds": 202.75664399092972,
          "startSeconds": 202.5708843537415,
          "spectralFlatness": 0.46270851374808614,
          "spectralCentroidHz": 1361.6629975762144
        },
        {
          "rmsDbfs": -25.397804104592083,
          "endSeconds": 204.70712018140588,
          "startSeconds": 204.52136054421769,
          "spectralFlatness": 0.5560701206385547,
          "spectralCentroidHz": 1611.5256132945008
        },
        {
          "rmsDbfs": -21.947646570858343,
          "endSeconds": 206.65759637188208,
          "startSeconds": 206.47183673469388,
          "spectralFlatness": 0.3370362048138415,
          "spectralCentroidHz": 1021.5007327713736
        },
        {
          "rmsDbfs": -23.487202632736896,
          "endSeconds": 208.60807256235827,
          "startSeconds": 208.42231292517008,
          "spectralFlatness": 0.5199637128953175,
          "spectralCentroidHz": 1509.933371044884
        },
        {
          "rmsDbfs": -17.15492316944223,
          "endSeconds": 210.55854875283447,
          "startSeconds": 210.37278911564627,
          "spectralFlatness": 0.4887511232996862,
          "spectralCentroidHz": 1623.8273454863654
        },
        {
          "rmsDbfs": -17.891423155898828,
          "endSeconds": 212.50902494331066,
          "startSeconds": 212.32326530612244,
          "spectralFlatness": 0.4685185698636646,
          "spectralCentroidHz": 1458.3569902239287
        },
        {
          "rmsDbfs": -26.566456178418647,
          "endSeconds": 214.45950113378686,
          "startSeconds": 214.27374149659863,
          "spectralFlatness": 0.5434386755742421,
          "spectralCentroidHz": 1533.0690149353345
        },
        {
          "rmsDbfs": -16.84584953275957,
          "endSeconds": 216.40997732426302,
          "startSeconds": 216.22421768707483,
          "spectralFlatness": 0.3236535953307689,
          "spectralCentroidHz": 1032.525931820241
        },
        {
          "rmsDbfs": -19.390712353971434,
          "endSeconds": 218.26757369614512,
          "startSeconds": 218.08181405895692,
          "spectralFlatness": 0.4273043016113975,
          "spectralCentroidHz": 1663.8769296586047
        },
        {
          "rmsDbfs": -15.801139764954273,
          "endSeconds": 220.21804988662132,
          "startSeconds": 220.03229024943312,
          "spectralFlatness": 0.35733622617271965,
          "spectralCentroidHz": 1334.230454384822
        },
        {
          "rmsDbfs": -19.51484703267345,
          "endSeconds": 222.1685260770975,
          "startSeconds": 221.98276643990928,
          "spectralFlatness": 0.30418341775169044,
          "spectralCentroidHz": 1241.594986639547
        },
        {
          "rmsDbfs": -20.07691074550135,
          "endSeconds": 224.1190022675737,
          "startSeconds": 223.93324263038548,
          "spectralFlatness": 0.37322963241969764,
          "spectralCentroidHz": 1392.322445809719
        },
        {
          "rmsDbfs": -20.771439565720545,
          "endSeconds": 226.0694784580499,
          "startSeconds": 225.88371882086167,
          "spectralFlatness": 0.4210377866488976,
          "spectralCentroidHz": 1370.8617082784974
        },
        {
          "rmsDbfs": -20.095478040129766,
          "endSeconds": 228.01995464852607,
          "startSeconds": 227.83419501133787,
          "spectralFlatness": 0.42291243728694683,
          "spectralCentroidHz": 1286.8339483529967
        },
        {
          "rmsDbfs": -20.46057467870866,
          "endSeconds": 229.97043083900226,
          "startSeconds": 229.78467120181406,
          "spectralFlatness": 0.40007010711075935,
          "spectralCentroidHz": 1329.196979549231
        },
        {
          "rmsDbfs": -20.68955519735454,
          "endSeconds": 231.92090702947846,
          "startSeconds": 231.73514739229026,
          "spectralFlatness": 0.4154406870013171,
          "spectralCentroidHz": 1303.6423050151586
        },
        {
          "rmsDbfs": -21.21273728580432,
          "endSeconds": 233.87138321995465,
          "startSeconds": 233.68562358276645,
          "spectralFlatness": 0.4119437067664739,
          "spectralCentroidHz": 1751.4054475908963
        },
        {
          "rmsDbfs": -15.937315873999808,
          "endSeconds": 235.82185941043085,
          "startSeconds": 235.63609977324262,
          "spectralFlatness": 0.34923604069383773,
          "spectralCentroidHz": 1124.1080379123741
        },
        {
          "rmsDbfs": -22.389195666697418,
          "endSeconds": 237.77233560090704,
          "startSeconds": 237.58657596371881,
          "spectralFlatness": 0.3269248622710029,
          "spectralCentroidHz": 1269.2252125138054
        },
        {
          "rmsDbfs": -34.66887128324191,
          "endSeconds": 239.7228117913832,
          "startSeconds": 239.537052154195,
          "spectralFlatness": 0.357247084343997,
          "spectralCentroidHz": 1547.8633722122856
        },
        {
          "rmsDbfs": -44.55099024410215,
          "endSeconds": 241.6732879818594,
          "startSeconds": 241.4875283446712,
          "spectralFlatness": 0.3970561504627466,
          "spectralCentroidHz": 1676.4564089666071
        },
        {
          "rmsDbfs": -63.91876824723687,
          "endSeconds": 243.6237641723356,
          "startSeconds": 243.4380045351474,
          "spectralFlatness": 0.47881066499486175,
          "spectralCentroidHz": 1864.8784392225639
        },
        {
          "rmsDbfs": -83.76747899818652,
          "endSeconds": 245.5742403628118,
          "startSeconds": 245.3884807256236,
          "spectralFlatness": 0.4796681257259774,
          "spectralCentroidHz": 1650.7823026536128
        },
        {
          "rmsDbfs": -240,
          "endSeconds": 247.524716553288,
          "startSeconds": 247.33895691609976,
          "spectralFlatness": 0,
          "spectralCentroidHz": 0
        }
      ],
      "abstentionReasons": []
    },
    "vocalArrangementAnalysis": {
      "method": "WINDOWED_FFT_MID_BAND_SALIENCE_AND_AUTOCORRELATION",
      "labelBasis": "Section boundaries use windowed spectral-flux novelty, RMS level changes, chroma movement and vocal-band activity changes. Repeated-section similarity and measured boundary energy/vocal contrasts inform provisional labels; position alone does not establish Intro or Outro.",
      "provenance": "SIGNAL_DERIVED_NO_STEM_WORKER",
      "limitations": [
        "Vocal-band activity and 70–500 Hz F0 candidates are inferred from the mixed uploaded master; this is not proof of human vocals, and instruments can produce similar energy and periodicity.",
        "No source separation or human-voice classifier is used; singing versus rap, lead versus backing, singer count, lyrics and delivery quality are not determined.",
        "Arrangement labels and transition triggers are deterministic provisional hypotheses and require human listening confirmation."
      ],
      "schemaVersion": "1.0.0",
      "analysisReason": "Percentage counts windows exceeding provisional 250–3500 Hz band-salience and spectral-harmonicity thresholds; it is not a calibrated probability of human vocals.",
      "analysisStatus": "MEASURED_SIGNAL",
      "vocalF0RangeHz": {
        "p10": 83.9,
        "p90": 126.2
      },
      "vocalMedianF0Hz": 108.7,
      "inferredSections": [
        {
          "index": 1,
          "label": "Section 1",
          "endSeconds": 2,
          "provisional": true,
          "startSeconds": 0
        },
        {
          "index": 2,
          "label": "Section 2",
          "endSeconds": 14,
          "provisional": true,
          "startSeconds": 2
        },
        {
          "index": 3,
          "label": "Section 3",
          "endSeconds": 76,
          "provisional": true,
          "startSeconds": 14
        },
        {
          "index": 4,
          "label": "Section 4",
          "endSeconds": 84,
          "provisional": true,
          "startSeconds": 76
        },
        {
          "index": 5,
          "label": "Section 5",
          "endSeconds": 94,
          "provisional": true,
          "startSeconds": 84
        },
        {
          "index": 6,
          "label": "Section 6",
          "endSeconds": 118,
          "provisional": true,
          "startSeconds": 94
        },
        {
          "index": 7,
          "label": "Section 7",
          "endSeconds": 126,
          "provisional": true,
          "startSeconds": 118
        },
        {
          "index": 8,
          "label": "Section 8",
          "endSeconds": 136,
          "provisional": true,
          "startSeconds": 126
        },
        {
          "index": 9,
          "label": "Section 9",
          "endSeconds": 156,
          "provisional": true,
          "startSeconds": 136
        },
        {
          "index": 10,
          "label": "Section 10",
          "endSeconds": 220,
          "provisional": true,
          "startSeconds": 156
        },
        {
          "index": 11,
          "label": "Section 11",
          "endSeconds": 247.61578231292518,
          "provisional": true,
          "startSeconds": 220
        }
      ],
      "vocalPresencePct": 66,
      "activeWindowCount": 1757,
      "analysisWindowCount": 2664,
      "detectedTransitions": [
        {
          "id": "T1",
          "reason": "Energy rise",
          "toLabel": "Section 2",
          "fromLabel": "Section 1",
          "timestampSeconds": 2
        },
        {
          "id": "T2",
          "reason": "Spectral change",
          "toLabel": "Section 3",
          "fromLabel": "Section 2",
          "timestampSeconds": 14
        },
        {
          "id": "T3",
          "reason": "Energy drop",
          "toLabel": "Section 4",
          "fromLabel": "Section 3",
          "timestampSeconds": 76
        },
        {
          "id": "T4",
          "reason": "Vocal re-entry",
          "toLabel": "Section 5",
          "fromLabel": "Section 4",
          "timestampSeconds": 84
        },
        {
          "id": "T5",
          "reason": "Vocal re-entry",
          "toLabel": "Section 6",
          "fromLabel": "Section 5",
          "timestampSeconds": 94
        },
        {
          "id": "T6",
          "reason": "Spectral change",
          "toLabel": "Section 7",
          "fromLabel": "Section 6",
          "timestampSeconds": 118
        },
        {
          "id": "T7",
          "reason": "Spectral change",
          "toLabel": "Section 8",
          "fromLabel": "Section 7",
          "timestampSeconds": 126
        },
        {
          "id": "T8",
          "reason": "Spectral change",
          "toLabel": "Section 9",
          "fromLabel": "Section 8",
          "timestampSeconds": 136
        },
        {
          "id": "T9",
          "reason": "Vocal re-entry",
          "toLabel": "Section 10",
          "fromLabel": "Section 9",
          "timestampSeconds": 156
        },
        {
          "id": "T10",
          "reason": "Spectral change",
          "toLabel": "Section 11",
          "fromLabel": "Section 10",
          "timestampSeconds": 220
        }
      ],
      "vocalActivityStatus": "SIGNAL_ACTIVITY_DETECTED",
      "vocalBandEnergyDbfs": -23.5,
      "vocalActivityIntervals": [
        {
          "endSeconds": 8.916462585034013,
          "startSeconds": 1.1145578231292517
        },
        {
          "endSeconds": 16.81124716553288,
          "startSeconds": 9.845260770975056
        },
        {
          "endSeconds": 19.4118820861678,
          "startSeconds": 17.46140589569161
        },
        {
          "endSeconds": 21.5481179138322,
          "startSeconds": 20.06204081632653
        },
        {
          "endSeconds": 27.30666666666667,
          "startSeconds": 22.291156462585032
        },
        {
          "endSeconds": 29.628662131519274,
          "startSeconds": 27.86394557823129
        },
        {
          "endSeconds": 35.944489795918365,
          "startSeconds": 30.1859410430839
        },
        {
          "endSeconds": 39.84544217687075,
          "startSeconds": 36.6875283446712
        },
        {
          "endSeconds": 74.76825396825397,
          "startSeconds": 40.40272108843537
        },
        {
          "endSeconds": 76.44009070294784,
          "startSeconds": 75.3255328798186
        },
        {
          "endSeconds": 78.57632653061225,
          "startSeconds": 77.09024943310658
        },
        {
          "endSeconds": 81.36272108843538,
          "startSeconds": 79.50512471655328
        },
        {
          "endSeconds": 91.67238095238095,
          "startSeconds": 82.29151927437641
        },
        {
          "endSeconds": 135.2330158730159,
          "startSeconds": 92.22965986394559
        },
        {
          "endSeconds": 136.71909297052153,
          "startSeconds": 135.8831746031746
        },
        {
          "endSeconds": 137.9265306122449,
          "startSeconds": 137.27637188208618
        },
        {
          "endSeconds": 147.40027210884352,
          "startSeconds": 138.85532879818595
        },
        {
          "endSeconds": 166.34775510204082,
          "startSeconds": 149.72226757369614
        },
        {
          "endSeconds": 171.54902494331066,
          "startSeconds": 166.99791383219954
        },
        {
          "endSeconds": 176.84317460317462,
          "startSeconds": 172.10630385487528
        },
        {
          "endSeconds": 180.09396825396826,
          "startSeconds": 177.40045351473924
        },
        {
          "endSeconds": 198.4841723356009,
          "startSeconds": 181.2085260770975
        },
        {
          "endSeconds": 207.49351473922903,
          "startSeconds": 199.04145124716553
        },
        {
          "endSeconds": 241.85904761904763,
          "startSeconds": 208.60807256235827
        }
      ]
    },
    "keyAnalysisFftButterflyCount": 9363456
  },
  "assessment": {
    "humanVocalReview": { "status": "CONFIRMED", "scope": "human_vocal_presence", "source": "USER_REVIEW" },
    "risks": [
      "Tonal centre is provisional (E minor) with low bootstrap share (0.49) and window agreement (0.125), so key‑dependent processing (e.g., pitch‑shifting) may be unreliable.",
      "Vocal presence is undetermined due to signal‑only diagnostics and lack of stem separation, creating risk for vocal‑centric remix or mastering decisions."
    ],
    "scorecard": {
      "tempoLaneFit": {
        "score": null,
        "rationale": "Not scored: the uploaded-master tempo estimate could not be confirmed, so a numeric tempo-to-lane comparison would not be sufficiently supported for this release."
      },
      "tonalConsensus": {
        "score": null,
        "rationale": "Not scored: the tonal resolver did not confirm a single key; provisional alternatives remain visible as unresolved evidence rather than a negative musical-quality score."
      },
      "releaseReadiness": {
        "score": null,
        "rationale": "Not scored: source-verified rights clearance, delivery confirmation, release status and master approval are not all present."
      },
      "rhythmicConsistency": {
        "score": null,
        "rationale": "Not scored: a provisional beat guide is available, but its timing has not been confirmed by listening across the recording, so rhythmic consistency cannot yet be assessed reliably for this release."
      },
      "dynamicRangeLoudness": {
        "score": null,
        "rationale": "Not scored: RMS-envelope spread and RMS dBFS are descriptive signal measurements, not mastering-readiness criteria. No destination-specific integrated-loudness, loudness-range or true-peak targets were supplied for this release."
      },
      "metadataCompleteness": {
        "score": 90,
        "rationale": "Deterministic completeness score across eight core release fields. Source-attributed values receive full credit; conflicting fields receive half credit, and absent fields receive no credit for this release."
      }
    },
    "strengths": [
      "Reconciled metadata from tidal and apple_music confirms title, artist, album, ISRC, and primary genre Pop with confidence 1, providing a solid identity foundation.",
      "Measured acoustic profile shows a moderate spectral centroid (median 1,333 Hz) and low high‑band energy ratio (median 0.006), indicating a warm, mid‑focused mix typical of 1980s pop productions.",
      "Spectral flatness median of 0.41 and crest factor median of 10.28 dB suggest a balanced frequency distribution and controlled dynamics, supporting mix clarity and listener accessibility."
    ],
    "confidence": 0.4,
    "limitations": [
      "The tonal centre remains provisional because the analysis windows provide insufficient bootstrap share and window agreement to meet the model’s confidence criteria.",
      "Tempo could not be determined reliably; the candidate BPM (93) has a prominence score of 0.0601 and low transient confidence, leading to a candidate status rather than a confirmed tempo."
    ],
    "evidenceGaps": [
      "BPM could not be confidently determined – tempo confidence is only 0.0601, well below the required 0.5 threshold for a confirmed tempo.",
      "Key and mode remain provisional – bootstrap share (0.492) and window agreement (0.125) do not meet the minimum thresholds for a confirmed tonal centre.",
      "Release‑date conflict – two reconciled providers list 1982‑11‑30 and 1982‑11‑29, requiring an authoritative source to resolve the discrepancy."
    ],
    "executionPlan": {
      "days30": "Review the master audio files and catalog metadata to verify all track versions, format deliveries, and rights information across platforms while maintaining strict compliance with available evidence.",
      "days60": "Conduct a comprehensive metadata audit across all participating distribution channels to ensure proper credits, release date tracking, and consistency with verified historical release documentation.",
      "days90": "Establish a structured monitoring routine for ongoing catalog maintenance, tracking metadata sync status, and ensuring long-term digital preservation and accuracy across all accessible database endpoints."
    },
    "promotionPlan": {
      "preRelease": "Establish momentum through strategic teaser assets highlighting core track metadata, utilizing historical context from Wikipedia regarding its origins as the fifth single from Thriller produced by Quincy Jones.",
      "postRelease": "Maintain long-term engagement via targeted playlist pitching and ongoing content campaigns that leverage community-driven tags from Last.fm such as 80s, soul, and rnb.",
      "contentIdeas": [
        "Create short-form video snippets discussing the historical production background and Quincy Jones collaboration.",
        "Design archival photo and lyric carousels highlighting the track's place within the iconic Thriller album era.",
        "Publish listening party streams or reaction formats focusing on the intricate instrumentation and vocal arrangements.",
        "Share genre-focused deep dives exploring the crossover elements between Pop, R&B, and 80s soul aesthetics."
      ],
      "releaseWindow": "Coordinate primary DSP delivery across Apple Music and Tidal, ensuring accurate metadata attribution for the reconciled Pop genre classification and driving immediate audience awareness.",
      "pitchingAngles": [
        "Pitch to curators focusing on classic 80s pop masterpieces and landmark Quincy Jones productions.",
        "Target mood-based editorial slots suited for driving energy and introspective dark atmospheric soundscapes.",
        "Submit to crossover playlists bridging classic pop heritage with contemporary soul and R&B sensibilities."
      ],
      "industryPractice": "Standard industry practice for catalog track promotion involves coordinating digital service provider updates, securing heritage editorial positioning, servicing community platforms like Last.fm and Wikipedia context, and deploying synchronized multi-channel content campaigns to maximize legacy audience retention.",
      "playlistCategories": [
        "Classic Pop Hits",
        "Retro Soul and R and B",
        "Eighties Masterpieces",
        "Quincy Jones Production Showcase"
      ]
    },
    "commercialRead": {
      "rationale": "ISRC-linked catalogue evidence supports recording identity, release context, label and DSP availability where returned. It does not establish audience or campaign performance: streams, listeners, saves, sales, revenue, playlist conversion and campaign outcomes require verified DSP analytics for a defined reporting period. Marketability remains undetermined until such source-attributed metrics are available.",
      "marketability": "undetermined"
    },
    "evidenceLabels": [
      {
        "claim": "Title, artist, album, and ISRC are consistent across tidal and apple_music.",
        "label": "RECONCILED",
        "source": "reconciliation.identity"
      },
      {
        "claim": "Primary genre identified as Pop with confidence 1 from apple_music.",
        "label": "RECONCILED",
        "source": "genreClassification.genres[0]"
      },
      {
        "claim": "Audio sample rate 44.1 kHz, 2‑channel stereo, duration 247.62 s.",
        "label": "OBSERVED",
        "source": "sonicDna.sampleRate"
      },
      {
        "claim": "Loudness measured at -14.9 LUFS, true‑peak -0.5 dBFS, RMS -18.67 dBFS.",
        "label": "OBSERVED",
        "source": "sonicDna.loudnessLufs"
      },
      {
        "claim": "Spectral centroid 1,227 Hz and bandwidth 1,439 Hz indicate a balanced frequency distribution.",
        "label": "OBSERVED",
        "source": "sonicDna.spectralCentroidHz"
      },
      {
        "claim": "Tempo candidate 93 BPM with confidence 0.0601, not sufficient for confirmation.",
        "label": "INFERRED",
        "source": "sonicDna.rhythmFeatures.tempoConfidence"
      }
    ],
    "laneHypothesis": "The track is most plausibly situated in the Pop lane. This conclusion is anchored by RECONCILED metadata that lists Apple Music as a provider assigning the primary genre \"Pop\" with confidence 1, and Tidal also supplying the same classification. The adjacent lanes suggested by the provider taxonomy (R&B, Hip‑Hop, House) reflect typical cross‑genre influences in mainstream pop, yet no quantitative evidence shifts the primary classification away from Pop.",
    "labelPartnerFit": {
      "partnerProfile": "Major and prominent independent record labels specializing in classic pop, R&B, and crossover catalog preservation, focusing on timeless production values and global heritage distribution.",
      "industryPractice": "Major and established independent music labels typically require fully cleared master rights, verified mechanical licenses, and comprehensive split sheets before entering into formal catalog licensing or distribution agreements.",
      "criteriaToDemonstrate": [
        "Demonstrate professional mixing standards suited for major commercial distribution.",
        "Provide clean and verified publishing split documentation for all credited songwriters.",
        "Establish clear historical catalog pedigree through recognized digital service providers.",
        "Verify master rights ownership clarity across all participating recording territories."
      ],
      "diligenceBeforeContact": "Verify all underlying composition ownership and neighboring rights registrations thoroughly before initiating formal correspondence with catalog-focused partner labels."
    },
    "listeningChecks": [
      "Verify that the final mix peaks below ‑0.5 dBFS and retains at least 2 LU of headroom for mastering.",
      "Compare the mix in both E‑minor and D‑major tonalities to determine which key best supports the melodic content and vocal presence.",
      "Listen for any masking in the 1 200–1 500 Hz region and apply gentle EQ cuts if the mix feels congested.",
      "Assess the impact of a light high‑shelf boost (8–10 kHz) on perceived air and ensure it does not introduce harshness."
    ],
    "releaseStrategy": {
      "priorities": [
        "Confirm the tonal centre and key signature with a qualified music analyst, as the current tonal resolution is provisional and key ambiguity could affect downstream licensing and playlist placement.",
        "Determine an accurate BPM value using a consensus‑based tempo detection method, since tempo could not be reliably extracted from the uploaded master and is required for DSP metadata completeness.",
        "Finalize the release date metadata by selecting the reconciled date (1982‑11‑30) and documenting the alternative date (1982‑11‑29) as a note, ensuring consistency across catalog entries and avoiding future ISRC conflicts."
      ],
      "recommendation": "The track \"Human Nature\" by Michael Jackson is fully identified and its core metadata (title, artist, album, ISRC, primary genre) is reconciled across Tidal and Apple Music, confirming a Pop classification with high confidence. The master audio is observed, and acoustic profiling shows a balanced spectral shape typical of 1980s pop productions. Given the verified provenance and the absence of critical metadata gaps, the recommendation is to proceed with a standard digital release on all major DSPs, preserving the existing metadata. Prior to launch, resolve the provisional key and missing BPM through a dedicated music‑theory analysis, and document the exact release date (1982‑11‑30) to avoid the minor discrepancy noted in the source data."
    },
    "aAndRPositioning": {
      "rationale": "The reconciled metadata from Tidal and Apple Music confirms the track is identified as Michael Jackson's \"Human Nature\" from the 1982 Thriller album, with a primary genre of Pop (confidence 1) and adjacent lanes R&B, Hip-Hop, and House. No observed commercial telemetry (streams, sales, playlist placements) is provided, and the external research (Last.fm community tags and Wikipedia) only offers contextual genre descriptors, not measured audience data.",
      "primaryLane": "Pop",
      "adjacentLanes": [
        "R&B",
        "Hip-Hop",
        "House"
      ]
    },
    "creativeIdentity": "A classic 1980s pop ballad with smooth mid‑range texture, warm tonal balance, and a melodic line that sits comfortably within the pop lane, reflecting the production style of Quincy Jones and Michael Jackson's vocal aesthetic.",
    "executiveSummary": "The track \"Human Nature\" by Michael Jackson is confirmed as a Pop recording from the Thriller album (release date 1982-11-30 per reconciled metadata from tidal and apple_music). Acoustic analysis shows a warm spectral centroid (median 1.33 kHz) and balanced spectral flatness (0.41), supporting its classic pop sound. However, key detection remains provisional and vocal presence cannot be verified without stem separation, introducing uncertainty for downstream processing.",
    "industryPractice": "Vocal tracks with detected activity but low band energy are typically processed with multiband compression, de‑essing, and subtle saturation to add presence while preserving the mix’s warm spectral balance.",
    "assessmentVersion": "audit-ar-v13-external-research-2026-11-30",
    "referencesToVerify": [
      "Apple Music metadata entry for \"Human Nature\" (Michael Jackson) showing primaryGenre=Pop, confidence=1 – retrieved via provider API on 2026-12-01 (source: apple_music).",
      "Tidal catalog record for \"Human Nature\" (Michael Jackson) confirming genre tag \"Pop\" – accessed 2026-12-01 (source: tidal).",
      "Last.fm community tags for the track listing \"pop, 80s, michael jackson, soul, rnb\" – retrieved 2026-12-01T11:03:25.063Z (source: lastfm, community_catalog, confidence 0.58, context only)."
    ],
    "verificationMethod": "To validate the lane hypothesis, cross‑reference the provider genre tags (Apple Music and Tidal) with the OBSERVED audio characteristics from the uploaded master. First, confirm that both providers independently assign the primary genre \"Pop\" (RECONCILED evidence). Second, examine the audio file for pop‑typical structural markers (verse‑chorus form, length ~4 min, stereo field, moderate loudness) which are present in the OBSERVED data. Third, assess the provisional tonal analysis (E minor) for compatibility with typical pop harmonic palettes, noting that key uncertainty does not override the strong provider consensus. Finally, document any discrepancies (e.g., community tags on Last.fm) as supplementary context but not as primary evidence. This multi‑source triangulation satisfies the requirement for RECONCILED metadata and OBSERVED audio evidence, establishing the Pop lane with high confidence.",
    "generationProvenance": {
      "model": "gemini-3.5-flash-lite",
      "provider": "gemini",
      "fieldGroups": {
        "risks": "narrative",
        "scorecard": "evidence-score",
        "strengths": "narrative",
        "confidence": "evidence-score",
        "limitations": "evidence-score",
        "evidenceGaps": "evidence-score",
        "executionPlan": "timeline",
        "promotionPlan": "promotion",
        "commercialRead": "positioning",
        "evidenceLabels": "evidence-score",
        "laneHypothesis": "comparables",
        "labelPartnerFit": "label-fit",
        "listeningChecks": "production",
        "releaseStrategy": "release",
        "aAndRPositioning": "positioning",
        "creativeIdentity": "narrative",
        "executiveSummary": "narrative",
        "industryPractice": "production",
        "assessmentVersion": "narrative",
        "referencesToVerify": "comparables",
        "verificationMethod": "comparables",
        "humanListeningChecklist": "evidence-score",
        "productionArrangementGuidance": "production"
      },
      "generatedAt": "2026-12-01T11:15:35.653Z",
      "promptVersion": "audit-ar-v13-external-research-2026-11-30",
      "fieldGroupProviders": {
        "release": "gemini",
        "timeline": "gemini",
        "label-fit": "gemini",
        "narrative": "gemini",
        "promotion": "gemini",
        "production": "gemini",
        "comparables": "gemini",
        "positioning": "gemini",
        "evidence-score": "gemini"
      }
    },
    "humanListeningChecklist": [
      "Verify that the vocal presence is audible and not masked by instrumentation, given the vocal activity ratio of 0.60.",
      "Listen for any clipping or distortion; true‑peak at -0.5 dBFS suggests headroom is sufficient but should be confirmed by ear.",
      "Check the balance between low‑mid and high‑mid frequencies; spectral centroid around 1.23 kHz is typical for pop but may need slight brightening.",
      "Assess the rhythmic feel; without a confirmed BPM, ensure the groove feels natural and not artificially stretched.",
      "Confirm that the overall dynamic range feels musical and not overly compressed, matching the measured 11 dB range."
    ],
    "productionArrangementGuidance": "The track’s loudness is measured at ‑14.9 LUFS with a true‑peak of ‑0.5 dBFS, indicating headroom for mastering; apply gentle bus compression to raise perceived cohesion while preserving the 11 dB dynamic range. The spectral centroid sits at 1 227 Hz and bandwidth at 1 440 Hz, suggesting a warm mid‑range focus—consider subtle high‑shelf EQ around 8–10 kHz to add air without exposing any harshness. Tempo analysis is provisional (candidate 93 BPM, confidence 0.06) and key detection is ambiguous between E‑minor and D‑major; experiment with a tempo‑locked groove at 92 BPM and test both harmonic centers in the mix to see which supports the vocal‑like activity (66 % vocal presence) best. The vocal band energy is low (‑23.5 dBFS) and periodicity is moderate; boost the vocal bus with a gentle upward‑compressor and a slight presence boost around 3–5 kHz to enhance intelligibility while keeping the overall RMS at ‑18.7 dBFS to maintain dynamic contrast."
  },
  "generatedAt": "2026-12-01T11:02:17.472181+00:00",
  "assessmentModel": "gemini-3.5-flash-lite",
  "tonalResolution": {
    "mode": "minor",
    "tonic": "E",
    "method": "circle_of_fifths_audio_first_v1",
    "status": "PROVISIONAL",
    "candidates": [
      {
        "mode": "minor",
        "score": 1.202226,
        "tonic": "E",
        "margin": 0,
        "pitchClass": 4,
        "bootstrapShare": 0.492188,
        "windowAgreement": 0.125
      },
      {
        "mode": "minor",
        "score": 1.178488,
        "tonic": "B",
        "margin": 0.019746,
        "pitchClass": 11,
        "bootstrapShare": 0.292969,
        "windowAgreement": 0.3125
      },
      {
        "mode": "minor",
        "score": 1.15332,
        "tonic": "A",
        "margin": 0.04068,
        "pitchClass": 9,
        "bootstrapShare": 0.105469,
        "windowAgreement": 0.125
      },
      {
        "mode": "major",
        "score": 1.09407,
        "tonic": "A",
        "margin": 0.089963,
        "pitchClass": 9,
        "bootstrapShare": 0.109375,
        "windowAgreement": 0.1875
      },
      {
        "mode": "major",
        "score": 1.069498,
        "tonic": "D",
        "margin": 0.110402,
        "pitchClass": 2,
        "bootstrapShare": 0,
        "windowAgreement": 0
      }
    ],
    "thresholds": {
      "minWindows": 3,
      "minMeanSalience": 0.12,
      "minBootstrapShare": 0.8,
      "minRunnerUpMargin": 0.025,
      "minWindowAgreement": 0.7,
      "bootstrapIterations": 256,
      "relativePairAmbiguityMargin": 0.04,
      "adjacentFifthsAmbiguityMargin": 0.04
    },
    "reasonCodes": [
      "LOW_WINDOW_CONSENSUS",
      "LOW_BOOTSTRAP_CONSENSUS",
      "LOW_RUNNER_UP_MARGIN",
      "ADJACENT_FIFTHS_AMBIGUITY"
    ],
    "meanSalience": 0.24342,
    "bootstrapShare": 0.492188,
    "runnerUpMargin": 0.019746,
    "windowAgreement": 0.125,
    "validWindowCount": 16,
    "downbeatAnchorWindowCount": 0,
    "cadenceWeightedWindowCount": 0
  },
  "reasonCodes": [
    "LOW_WINDOW_CONSENSUS",
    "LOW_BOOTSTRAP_CONSENSUS",
    "LOW_RUNNER_UP_MARGIN",
    "ADJACENT_FIFTHS_AMBIGUITY"
  ],
  "meanSalience": 0.24342,
  "bootstrapShare": 0.492188,
  "runnerUpMargin": 0.019746,
  "windowAgreement": 0.125,
  "validWindowCount": 16,
  "downbeatAnchorWindowCount": 0,
  "cadenceWeightedWindowCount": 0,
  "assessmentStatus": "completed",
  "assessmentProvider": "groq",
  "vocalAndSectionPageData": {
    "method": "autocorrelation_voiced_periodicity",
    "status": "signal_diagnostics_only",
    "labelBasis": "Section boundaries use windowed spectral-flux novelty, RMS level changes, chroma movement and vocal-band activity changes. Repeated-section similarity and measured boundary energy/vocal contrasts inform provisional labels; position alone does not establish Intro or Outro.",
    "provenance": "SIGNAL_DERIVED_NO_STEM_WORKER",
    "limitations": [
      "Vocal-band activity and 70–500 Hz F0 candidates are inferred from the mixed uploaded master; this is not proof of human vocals, and instruments can produce similar energy and periodicity.",
      "No source separation or human-voice classifier is used; singing versus rap, lead versus backing, singer count, lyrics and delivery quality are not determined.",
      "Arrangement labels and transition triggers are deterministic provisional hypotheses and require human listening confirmation."
    ],
    "sampledFrames": 501,
    "schemaVersion": "1.0.0",
    "voicePresence": "undetermined",
    "analysisReason": "Percentage counts windows exceeding provisional 250–3500 Hz band-salience and spectral-harmonicity thresholds; it is not a calibrated probability of human vocals.",
    "analysisStatus": "MEASURED_SIGNAL",
    "periodicFrames": 302,
    "vocalF0RangeHz": {
      "p10": 83.9,
      "p90": 126.2
    },
    "vocalMedianF0Hz": 108.7,
    "inferredSections": [
      {
        "index": 1,
        "label": "Section 1",
        "endSeconds": 2,
        "provisional": true,
        "startSeconds": 0
      },
      {
        "index": 2,
        "label": "Section 2",
        "endSeconds": 14,
        "provisional": true,
        "startSeconds": 2
      },
      {
        "index": 3,
        "label": "Section 3",
        "endSeconds": 76,
        "provisional": true,
        "startSeconds": 14
      },
      {
        "index": 4,
        "label": "Section 4",
        "endSeconds": 84,
        "provisional": true,
        "startSeconds": 76
      },
      {
        "index": 5,
        "label": "Section 5",
        "endSeconds": 94,
        "provisional": true,
        "startSeconds": 84
      },
      {
        "index": 6,
        "label": "Section 6",
        "endSeconds": 118,
        "provisional": true,
        "startSeconds": 94
      },
      {
        "index": 7,
        "label": "Section 7",
        "endSeconds": 126,
        "provisional": true,
        "startSeconds": 118
      },
      {
        "index": 8,
        "label": "Section 8",
        "endSeconds": 136,
        "provisional": true,
        "startSeconds": 126
      },
      {
        "index": 9,
        "label": "Section 9",
        "endSeconds": 156,
        "provisional": true,
        "startSeconds": 136
      },
      {
        "index": 10,
        "label": "Section 10",
        "endSeconds": 220,
        "provisional": true,
        "startSeconds": 156
      },
      {
        "index": 11,
        "label": "Section 11",
        "endSeconds": 247.61578231292518,
        "provisional": true,
        "startSeconds": 220
      }
    ],
    "vocalPresencePct": 66,
    "activeWindowCount": 1757,
    "lowerFundamentalHz": 81.66666666666667,
    "upperFundamentalHz": 268.9024390243902,
    "analysisWindowCount": 2664,
    "detectedTransitions": [
      {
        "id": "T1",
        "reason": "Energy rise",
        "toLabel": "Section 2",
        "fromLabel": "Section 1",
        "timestampSeconds": 2
      },
      {
        "id": "T2",
        "reason": "Spectral change",
        "toLabel": "Section 3",
        "fromLabel": "Section 2",
        "timestampSeconds": 14
      },
      {
        "id": "T3",
        "reason": "Energy drop",
        "toLabel": "Section 4",
        "fromLabel": "Section 3",
        "timestampSeconds": 76
      },
      {
        "id": "T4",
        "reason": "Vocal re-entry",
        "toLabel": "Section 5",
        "fromLabel": "Section 4",
        "timestampSeconds": 84
      },
      {
        "id": "T5",
        "reason": "Vocal re-entry",
        "toLabel": "Section 6",
        "fromLabel": "Section 5",
        "timestampSeconds": 94
      },
      {
        "id": "T6",
        "reason": "Spectral change",
        "toLabel": "Section 7",
        "fromLabel": "Section 6",
        "timestampSeconds": 118
      },
      {
        "id": "T7",
        "reason": "Spectral change",
        "toLabel": "Section 8",
        "fromLabel": "Section 7",
        "timestampSeconds": 126
      },
      {
        "id": "T8",
        "reason": "Spectral change",
        "toLabel": "Section 9",
        "fromLabel": "Section 8",
        "timestampSeconds": 136
      },
      {
        "id": "T9",
        "reason": "Vocal re-entry",
        "toLabel": "Section 10",
        "fromLabel": "Section 9",
        "timestampSeconds": 156
      },
      {
        "id": "T10",
        "reason": "Spectral change",
        "toLabel": "Section 11",
        "fromLabel": "Section 10",
        "timestampSeconds": 220
      }
    ],
    "medianFundamentalHz": 102.56035825545172,
    "vocalActivityStatus": "SIGNAL_ACTIVITY_DETECTED",
    "vocalBandEnergyDbfs": -23.5,
    "vocalActivityIntervals": [
      {
        "endSeconds": 8.916462585034013,
        "startSeconds": 1.1145578231292517
      },
      {
        "endSeconds": 16.81124716553288,
        "startSeconds": 9.845260770975056
      },
      {
        "endSeconds": 19.4118820861678,
        "startSeconds": 17.46140589569161
      },
      {
        "endSeconds": 21.5481179138322,
        "startSeconds": 20.06204081632653
      },
      {
        "endSeconds": 27.30666666666667,
        "startSeconds": 22.291156462585032
      },
      {
        "endSeconds": 29.628662131519274,
        "startSeconds": 27.86394557823129
      },
      {
        "endSeconds": 35.944489795918365,
        "startSeconds": 30.1859410430839
      },
      {
        "endSeconds": 39.84544217687075,
        "startSeconds": 36.6875283446712
      },
      {
        "endSeconds": 74.76825396825397,
        "startSeconds": 40.40272108843537
      },
      {
        "endSeconds": 76.44009070294784,
        "startSeconds": 75.3255328798186
      },
      {
        "endSeconds": 78.57632653061225,
        "startSeconds": 77.09024943310658
      },
      {
        "endSeconds": 81.36272108843538,
        "startSeconds": 79.50512471655328
      },
      {
        "endSeconds": 91.67238095238095,
        "startSeconds": 82.29151927437641
      },
      {
        "endSeconds": 135.2330158730159,
        "startSeconds": 92.22965986394559
      },
      {
        "endSeconds": 136.71909297052153,
        "startSeconds": 135.8831746031746
      },
      {
        "endSeconds": 137.9265306122449,
        "startSeconds": 137.27637188208618
      },
      {
        "endSeconds": 147.40027210884352,
        "startSeconds": 138.85532879818595
      },
      {
        "endSeconds": 166.34775510204082,
        "startSeconds": 149.72226757369614
      },
      {
        "endSeconds": 171.54902494331066,
        "startSeconds": 166.99791383219954
      },
      {
        "endSeconds": 176.84317460317462,
        "startSeconds": 172.10630385487528
      },
      {
        "endSeconds": 180.09396825396826,
        "startSeconds": 177.40045351473924
      },
      {
        "endSeconds": 198.4841723356009,
        "startSeconds": 181.2085260770975
      },
      {
        "endSeconds": 207.49351473922903,
        "startSeconds": 199.04145124716553
      },
      {
        "endSeconds": 241.85904761904763,
        "startSeconds": 208.60807256235827
      }
    ],
    "periodicityActivityRatio": 0.6028,
    "energyOverTime": [
      {
        "value": -158.39212391088304,
        "timeSeconds": 0.5
      },
      {
        "value": -19.40670840488768,
        "timeSeconds": 1.5
      },
      {
        "value": -19.952192234290433,
        "timeSeconds": 2.5
      },
      {
        "value": -18.890878094916314,
        "timeSeconds": 3.5
      },
      {
        "value": -21.23616806651835,
        "timeSeconds": 4.5
      },
      {
        "value": -16.718100084816847,
        "timeSeconds": 5.5
      },
      {
        "value": -18.31205260164279,
        "timeSeconds": 6.5
      },
      {
        "value": -17.410313850231056,
        "timeSeconds": 7.5
      },
      {
        "value": -18.941690458799375,
        "timeSeconds": 8.5
      },
      {
        "value": -16.892614757240004,
        "timeSeconds": 9.5
      },
      {
        "value": -19.04737958450305,
        "timeSeconds": 10.5
      },
      {
        "value": -16.745646379909683,
        "timeSeconds": 11.5
      },
      {
        "value": -19.246416542278702,
        "timeSeconds": 12.5
      },
      {
        "value": -20.040924134201585,
        "timeSeconds": 13.5
      },
      {
        "value": -18.992857342653686,
        "timeSeconds": 14.5
      },
      {
        "value": -18.202854838961517,
        "timeSeconds": 15.5
      },
      {
        "value": -17.055646775995193,
        "timeSeconds": 16.5
      },
      {
        "value": -19.58696982568379,
        "timeSeconds": 17.5
      },
      {
        "value": -18.12135276458716,
        "timeSeconds": 18.5
      },
      {
        "value": -19.311605833323526,
        "timeSeconds": 19.5
      },
      {
        "value": -20.61603800735153,
        "timeSeconds": 20.5
      },
      {
        "value": -17.998709393500732,
        "timeSeconds": 21.5
      },
      {
        "value": -18.744498286692593,
        "timeSeconds": 22.5
      },
      {
        "value": -18.387636619983446,
        "timeSeconds": 23.5
      },
      {
        "value": -20.11776997152326,
        "timeSeconds": 24.5
      },
      {
        "value": -18.31565697608946,
        "timeSeconds": 25.5
      },
      {
        "value": -18.641520457074087,
        "timeSeconds": 26.5
      },
      {
        "value": -19.115063036242674,
        "timeSeconds": 27.5
      },
      {
        "value": -17.679675619207575,
        "timeSeconds": 28.5
      },
      {
        "value": -18.462499523495005,
        "timeSeconds": 29.5
      },
      {
        "value": -17.50756697883864,
        "timeSeconds": 30.5
      },
      {
        "value": -19.220400146673025,
        "timeSeconds": 31.5
      },
      {
        "value": -16.985691018544006,
        "timeSeconds": 32.5
      },
      {
        "value": -19.055851131515304,
        "timeSeconds": 33.5
      },
      {
        "value": -19.104266535180944,
        "timeSeconds": 34.5
      },
      {
        "value": -19.167586197006802,
        "timeSeconds": 35.5
      },
      {
        "value": -19.348602983734434,
        "timeSeconds": 36.5
      },
      {
        "value": -17.545164183042345,
        "timeSeconds": 37.5
      },
      {
        "value": -16.60770272216196,
        "timeSeconds": 38.5
      },
      {
        "value": -19.50573023085612,
        "timeSeconds": 39.5
      },
      {
        "value": -19.281944206542896,
        "timeSeconds": 40.5
      },
      {
        "value": -19.91828577053839,
        "timeSeconds": 41.5
      },
      {
        "value": -17.56858186821795,
        "timeSeconds": 42.5
      },
      {
        "value": -17.030184748748603,
        "timeSeconds": 43.5
      },
      {
        "value": -21.415171373513402,
        "timeSeconds": 44.5
      },
      {
        "value": -17.434326780034837,
        "timeSeconds": 45.5
      },
      {
        "value": -19.233689801510092,
        "timeSeconds": 46.5
      },
      {
        "value": -17.401226836866424,
        "timeSeconds": 47.5
      },
      {
        "value": -18.598930700658997,
        "timeSeconds": 48.5
      },
      {
        "value": -17.240737590763086,
        "timeSeconds": 49.5
      },
      {
        "value": -17.764239219995023,
        "timeSeconds": 50.5
      },
      {
        "value": -18.1899340726585,
        "timeSeconds": 51.5
      },
      {
        "value": -17.05256262779597,
        "timeSeconds": 52.5
      },
      {
        "value": -21.005490299031653,
        "timeSeconds": 53.5
      },
      {
        "value": -22.493385761380914,
        "timeSeconds": 54.5
      },
      {
        "value": -18.40473801577787,
        "timeSeconds": 55.5
      },
      {
        "value": -17.938572964618224,
        "timeSeconds": 56.5
      },
      {
        "value": -17.564392426512853,
        "timeSeconds": 57.5
      },
      {
        "value": -21.58557420642294,
        "timeSeconds": 58.5
      },
      {
        "value": -19.94689088594104,
        "timeSeconds": 59.5
      },
      {
        "value": -19.007608710156294,
        "timeSeconds": 60.5
      },
      {
        "value": -16.682252285027733,
        "timeSeconds": 61.5
      },
      {
        "value": -19.044511320899485,
        "timeSeconds": 62.5
      },
      {
        "value": -18.845235514616327,
        "timeSeconds": 63.5
      },
      {
        "value": -19.682236729141962,
        "timeSeconds": 64.5
      },
      {
        "value": -18.683570837186856,
        "timeSeconds": 65.5
      },
      {
        "value": -18.17828663866222,
        "timeSeconds": 66.5
      },
      {
        "value": -18.11131783576592,
        "timeSeconds": 67.5
      },
      {
        "value": -18.186199753122512,
        "timeSeconds": 68.5
      },
      {
        "value": -19.561248498998186,
        "timeSeconds": 69.5
      },
      {
        "value": -20.170520109377197,
        "timeSeconds": 70.5
      },
      {
        "value": -18.09123512190246,
        "timeSeconds": 71.5
      },
      {
        "value": -19.110123277771827,
        "timeSeconds": 72.5
      },
      {
        "value": -18.798755463860598,
        "timeSeconds": 73.5
      },
      {
        "value": -18.602428089546187,
        "timeSeconds": 74.5
      },
      {
        "value": -21.648711118401085,
        "timeSeconds": 75.5
      },
      {
        "value": -18.88217824959501,
        "timeSeconds": 76.5
      },
      {
        "value": -17.735027723320023,
        "timeSeconds": 77.5
      },
      {
        "value": -18.36081716686027,
        "timeSeconds": 78.5
      },
      {
        "value": -18.962845386476673,
        "timeSeconds": 79.5
      },
      {
        "value": -19.985573366155386,
        "timeSeconds": 80.5
      },
      {
        "value": -17.92620341788102,
        "timeSeconds": 81.5
      },
      {
        "value": -20.94868423533526,
        "timeSeconds": 82.5
      },
      {
        "value": -17.706697709236746,
        "timeSeconds": 83.5
      },
      {
        "value": -17.75036631610518,
        "timeSeconds": 84.5
      },
      {
        "value": -18.23807135963238,
        "timeSeconds": 85.5
      },
      {
        "value": -18.698826565900355,
        "timeSeconds": 86.5
      },
      {
        "value": -17.8564091195149,
        "timeSeconds": 87.5
      },
      {
        "value": -17.078423899889085,
        "timeSeconds": 88.5
      },
      {
        "value": -19.275920621296734,
        "timeSeconds": 89.5
      },
      {
        "value": -16.80897133438173,
        "timeSeconds": 90.5
      },
      {
        "value": -18.281979222207877,
        "timeSeconds": 91.5
      },
      {
        "value": -16.97652139758726,
        "timeSeconds": 92.5
      },
      {
        "value": -17.405234025836524,
        "timeSeconds": 93.5
      },
      {
        "value": -19.061904776661848,
        "timeSeconds": 94.5
      },
      {
        "value": -19.053397440182785,
        "timeSeconds": 95.5
      },
      {
        "value": -18.508990280541994,
        "timeSeconds": 96.5
      },
      {
        "value": -18.044375217663053,
        "timeSeconds": 97.5
      },
      {
        "value": -17.75232825218112,
        "timeSeconds": 98.5
      },
      {
        "value": -19.527260177328316,
        "timeSeconds": 99.5
      },
      {
        "value": -18.718685542579475,
        "timeSeconds": 100.5
      },
      {
        "value": -20.321293148869106,
        "timeSeconds": 101.5
      },
      {
        "value": -18.138098816852718,
        "timeSeconds": 102.5
      },
      {
        "value": -18.436051016614037,
        "timeSeconds": 103.5
      },
      {
        "value": -17.37544552319719,
        "timeSeconds": 104.5
      },
      {
        "value": -19.01769854912599,
        "timeSeconds": 105.5
      },
      {
        "value": -20.628719406813598,
        "timeSeconds": 106.5
      },
      {
        "value": -17.2919982870518,
        "timeSeconds": 107.5
      },
      {
        "value": -17.274170074086342,
        "timeSeconds": 108.5
      },
      {
        "value": -17.40069645210245,
        "timeSeconds": 109.5
      },
      {
        "value": -18.954767619689424,
        "timeSeconds": 110.5
      },
      {
        "value": -23.69528066211176,
        "timeSeconds": 111.5
      },
      {
        "value": -17.91682929718904,
        "timeSeconds": 112.5
      },
      {
        "value": -17.877206326152937,
        "timeSeconds": 113.5
      },
      {
        "value": -18.652809225522944,
        "timeSeconds": 114.5
      },
      {
        "value": -17.128598140176624,
        "timeSeconds": 115.5
      },
      {
        "value": -19.029771943666386,
        "timeSeconds": 116.5
      },
      {
        "value": -16.720339184517528,
        "timeSeconds": 117.5
      },
      {
        "value": -19.06195819484196,
        "timeSeconds": 118.5
      },
      {
        "value": -17.71882928164048,
        "timeSeconds": 119.5
      },
      {
        "value": -17.58738926141227,
        "timeSeconds": 120.5
      },
      {
        "value": -19.36386431247276,
        "timeSeconds": 121.5
      },
      {
        "value": -18.272885896172923,
        "timeSeconds": 122.5
      },
      {
        "value": -20.816991527078827,
        "timeSeconds": 123.5
      },
      {
        "value": -20.982592331299866,
        "timeSeconds": 124.5
      },
      {
        "value": -17.16496911930645,
        "timeSeconds": 125.5
      },
      {
        "value": -19.206890819120947,
        "timeSeconds": 126.5
      },
      {
        "value": -18.54500001672719,
        "timeSeconds": 127.5
      },
      {
        "value": -17.76779872753557,
        "timeSeconds": 128.5
      },
      {
        "value": -20.806820399928508,
        "timeSeconds": 129.5
      },
      {
        "value": -16.37049581968027,
        "timeSeconds": 130.5
      },
      {
        "value": -17.723375654361085,
        "timeSeconds": 131.5
      },
      {
        "value": -16.9776817099854,
        "timeSeconds": 132.5
      },
      {
        "value": -18.790144886438785,
        "timeSeconds": 133.5
      },
      {
        "value": -17.022559546292165,
        "timeSeconds": 134.5
      },
      {
        "value": -19.43043799092495,
        "timeSeconds": 135.5
      },
      {
        "value": -17.859615711059853,
        "timeSeconds": 136.5
      },
      {
        "value": -19.942327124882176,
        "timeSeconds": 137.5
      },
      {
        "value": -19.334542555115767,
        "timeSeconds": 138.5
      },
      {
        "value": -17.650169313364785,
        "timeSeconds": 139.5
      },
      {
        "value": -19.81080185773336,
        "timeSeconds": 140.5
      },
      {
        "value": -17.88436867763206,
        "timeSeconds": 141.5
      },
      {
        "value": -20.273154185109462,
        "timeSeconds": 142.5
      },
      {
        "value": -18.559190448741308,
        "timeSeconds": 143.5
      },
      {
        "value": -18.883711922201044,
        "timeSeconds": 144.5
      },
      {
        "value": -19.148685127015646,
        "timeSeconds": 145.5
      },
      {
        "value": -17.53374773647987,
        "timeSeconds": 146.5
      },
      {
        "value": -18.878529063025788,
        "timeSeconds": 147.5
      },
      {
        "value": -18.493376286889237,
        "timeSeconds": 148.5
      },
      {
        "value": -17.054089942310245,
        "timeSeconds": 149.5
      },
      {
        "value": -19.622742661523578,
        "timeSeconds": 150.5
      },
      {
        "value": -17.668596632573593,
        "timeSeconds": 151.5
      },
      {
        "value": -16.512489119751738,
        "timeSeconds": 152.5
      },
      {
        "value": -16.171166905029317,
        "timeSeconds": 153.5
      },
      {
        "value": -18.446799381390225,
        "timeSeconds": 154.5
      },
      {
        "value": -18.20464763202308,
        "timeSeconds": 155.5
      },
      {
        "value": -20.071419445294218,
        "timeSeconds": 156.5
      },
      {
        "value": -19.14966220730015,
        "timeSeconds": 157.5
      },
      {
        "value": -19.14460110586837,
        "timeSeconds": 158.5
      },
      {
        "value": -17.91221100710212,
        "timeSeconds": 159.5
      },
      {
        "value": -18.617041478319482,
        "timeSeconds": 160.5
      },
      {
        "value": -19.50824177507024,
        "timeSeconds": 161.5
      },
      {
        "value": -18.914850273590915,
        "timeSeconds": 162.5
      },
      {
        "value": -19.83071939019939,
        "timeSeconds": 163.5
      },
      {
        "value": -19.186751176286613,
        "timeSeconds": 164.5
      },
      {
        "value": -17.75253807246857,
        "timeSeconds": 165.5
      },
      {
        "value": -18.7685463381017,
        "timeSeconds": 166.5
      },
      {
        "value": -18.557656657419695,
        "timeSeconds": 167.5
      },
      {
        "value": -19.61970884944887,
        "timeSeconds": 168.5
      },
      {
        "value": -17.626846954640513,
        "timeSeconds": 169.5
      },
      {
        "value": -18.002786359610848,
        "timeSeconds": 170.5
      },
      {
        "value": -18.387939948481687,
        "timeSeconds": 171.5
      },
      {
        "value": -18.346403118737868,
        "timeSeconds": 172.5
      },
      {
        "value": -22.904568499660655,
        "timeSeconds": 173.5
      },
      {
        "value": -17.00817686643492,
        "timeSeconds": 174.5
      },
      {
        "value": -17.514332633621134,
        "timeSeconds": 175.5
      },
      {
        "value": -18.066759396746782,
        "timeSeconds": 176.5
      },
      {
        "value": -18.92830418894078,
        "timeSeconds": 177.5
      },
      {
        "value": -24.92635450038419,
        "timeSeconds": 178.5
      },
      {
        "value": -17.46784198822979,
        "timeSeconds": 179.5
      },
      {
        "value": -17.711900855329823,
        "timeSeconds": 180.5
      },
      {
        "value": -17.721795274577275,
        "timeSeconds": 181.5
      },
      {
        "value": -17.34144844743068,
        "timeSeconds": 182.5
      },
      {
        "value": -18.73547747937288,
        "timeSeconds": 183.5
      },
      {
        "value": -17.917440815880383,
        "timeSeconds": 184.5
      },
      {
        "value": -17.780105106259565,
        "timeSeconds": 185.5
      },
      {
        "value": -18.826692094760208,
        "timeSeconds": 186.5
      },
      {
        "value": -17.988601762792996,
        "timeSeconds": 187.5
      },
      {
        "value": -19.123387931902585,
        "timeSeconds": 188.5
      },
      {
        "value": -17.97241646529024,
        "timeSeconds": 189.5
      },
      {
        "value": -18.75108784589216,
        "timeSeconds": 190.5
      },
      {
        "value": -17.88064587123121,
        "timeSeconds": 191.5
      },
      {
        "value": -17.570187270323725,
        "timeSeconds": 192.5
      },
      {
        "value": -17.81973964124125,
        "timeSeconds": 193.5
      },
      {
        "value": -19.80460059949289,
        "timeSeconds": 194.5
      },
      {
        "value": -17.73559118276822,
        "timeSeconds": 195.5
      },
      {
        "value": -17.695167195870283,
        "timeSeconds": 196.5
      },
      {
        "value": -18.26399571998,
        "timeSeconds": 197.5
      },
      {
        "value": -21.4012076814401,
        "timeSeconds": 198.5
      },
      {
        "value": -20.92428727904108,
        "timeSeconds": 199.5
      },
      {
        "value": -17.95300458431019,
        "timeSeconds": 200.5
      },
      {
        "value": -18.39499085044542,
        "timeSeconds": 201.5
      },
      {
        "value": -18.88831752334523,
        "timeSeconds": 202.5
      },
      {
        "value": -19.16948502048625,
        "timeSeconds": 203.5
      },
      {
        "value": -24.655818041207258,
        "timeSeconds": 204.5
      },
      {
        "value": -17.41305650934291,
        "timeSeconds": 205.5
      },
      {
        "value": -17.794223958780716,
        "timeSeconds": 206.5
      },
      {
        "value": -17.89019579880948,
        "timeSeconds": 207.5
      },
      {
        "value": -20.1253160582799,
        "timeSeconds": 208.5
      },
      {
        "value": -24.30293955922428,
        "timeSeconds": 209.5
      },
      {
        "value": -17.24892171856141,
        "timeSeconds": 210.5
      },
      {
        "value": -18.306476599185913,
        "timeSeconds": 211.5
      },
      {
        "value": -17.25332355820056,
        "timeSeconds": 212.5
      },
      {
        "value": -20.987411995301617,
        "timeSeconds": 213.5
      },
      {
        "value": -21.860546920861673,
        "timeSeconds": 214.5
      },
      {
        "value": -19.649779757916434,
        "timeSeconds": 215.5
      },
      {
        "value": -16.738971225758128,
        "timeSeconds": 216.5
      },
      {
        "value": -18.86505338694856,
        "timeSeconds": 217.5
      },
      {
        "value": -18.671734054125665,
        "timeSeconds": 218.5
      },
      {
        "value": -19.851264231888088,
        "timeSeconds": 219.5
      },
      {
        "value": -17.1635600219026,
        "timeSeconds": 220.5
      },
      {
        "value": -17.549460847496462,
        "timeSeconds": 221.5
      },
      {
        "value": -19.121728341106966,
        "timeSeconds": 222.5
      },
      {
        "value": -18.873433335181385,
        "timeSeconds": 223.5
      },
      {
        "value": -18.898642977722872,
        "timeSeconds": 224.5
      },
      {
        "value": -16.876758053325585,
        "timeSeconds": 225.5
      },
      {
        "value": -19.32232359726588,
        "timeSeconds": 226.5
      },
      {
        "value": -19.20014176996378,
        "timeSeconds": 227.5
      },
      {
        "value": -17.940694224734237,
        "timeSeconds": 228.5
      },
      {
        "value": -20.071734997772687,
        "timeSeconds": 229.5
      },
      {
        "value": -16.821045558421833,
        "timeSeconds": 230.5
      },
      {
        "value": -19.802216615599857,
        "timeSeconds": 231.5
      },
      {
        "value": -19.754804947603287,
        "timeSeconds": 232.5
      },
      {
        "value": -18.662615564649666,
        "timeSeconds": 233.5
      },
      {
        "value": -19.258797887351637,
        "timeSeconds": 234.5
      },
      {
        "value": -17.190981589700094,
        "timeSeconds": 235.5
      },
      {
        "value": -17.457648302484902,
        "timeSeconds": 236.5
      },
      {
        "value": -20.675987176531155,
        "timeSeconds": 237.5
      },
      {
        "value": -25.50289967221753,
        "timeSeconds": 238.5
      },
      {
        "value": -32.792131624179476,
        "timeSeconds": 239.5
      },
      {
        "value": -40.22701130092976,
        "timeSeconds": 240.5
      },
      {
        "value": -44.11143087290493,
        "timeSeconds": 241.5
      },
      {
        "value": -50.34060833363479,
        "timeSeconds": 242.5
      },
      {
        "value": -60.996098413238606,
        "timeSeconds": 243.5
      },
      {
        "value": -72.00954963381739,
        "timeSeconds": 244.5
      },
      {
        "value": -82.90609766139666,
        "timeSeconds": 245.5
      },
      {
        "value": -92.50136678531364,
        "timeSeconds": 246.5
      },
      {
        "value": -240,
        "timeSeconds": 247.30789115646257
      }
    ]
  }
};
