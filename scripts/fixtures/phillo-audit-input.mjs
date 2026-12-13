export const philloAuditInput = {
  "auditId": "45cdc1e9-547f-40e4-a5da-d7a357d71523",
  "evidence": {
    "upc": null,
    "isrc": null,
    "album": "Hole-Hearted - EP",
    "genre": "Afro Soul",
    "label": null,
    "title": "Phillo",
    "artist": "Stunixx",
    "status": "completed",
    "sources": [
      {
        "url": "https://music.apple.com/ng/album/phillo/1834560217?i=1834560222&uo=4",
        "provider": "apple_music",
        "catalogId": "1834560222",
        "sourceUrl": "https://music.apple.com/ng/album/phillo/1834560217?i=1834560222",
        "evidenceClass": "RECOGNIZED"
      },
      {
        "provider": "id3",
        "evidenceClass": "RECOGNIZED"
      }
    ],
    "auditType": "AUDIO-BASED AUDIT",
    "catalogId": "1834560222",
    "catalogUrl": "https://music.apple.com/ng/album/phillo/1834560217?i=1834560222",
    "sourceType": "combined",
    "masterAudio": {
      "status": "uploaded",
      "channels": 2,
      "fileName": "Phillo - Stunixx.mp3",
      "mimeType": "audio/mpeg",
      "sampleRate": 48000,
      "durationSeconds": 192.048
    },
    "releaseDate": "2025-08-24",
    "catalogSources": [
      {
        "url": "https://music.apple.com/ng/album/phillo/1834560217?i=1834560222",
        "status": "recognized",
        "platform": "apple_music",
        "catalogId": "1834560222",
        "reason": "Apple Music recognized the submitted catalogue link.",
        "canonicalUrl": "https://music.apple.com/ng/album/phillo/1834560217?i=1834560222"
      }
    ],
    "reconciliation": {
      "conflicts": [
        {
          "field": "album",
          "values": [
            "Hole-Hearted - EP",
            "Hole-Hearted"
          ]
        }
      ]
    },
    "catalogMetadata": {
      "trackId": 1834560222,
      "trackName": "Phillo",
      "artistName": "Stunixx",
      "releaseDate": "2025-08-24T12:00:00Z",
      "collectionId": 1834560217,
      "collectionName": "Hole-Hearted - EP",
      "primaryGenreName": "Afro Soul"
    },
    "catalogPlatform": "apple_music",
    "fieldProvenance": {
      "upc": "not_supplied",
      "isrc": "not_supplied",
      "album": "apple_music",
      "genre": "apple_music",
      "label": "not_supplied",
      "title": "apple_music",
      "artist": "apple_music",
      "releaseDate": "apple_music"
    },
    "sourceCombination": "combined",
    "metadataSourcesChecked": [
      "Apple Music",
      "Audio file tags"
    ],
    "providerResponses": [
      "Apple Music: recognized"
    ]
  },
  "sonicDna": {
    "bpm": null,
    "key": null,
    "mode": null,
    "channels": 2,
    "provenance": "uploaded_audio_master",
    "durationSeconds": 192.03697916666667,
    "sampleRate": 48000,
    "loudnessLufs": -11.4,
    "rmsLevelDbfs": -13.195236193949233,
    "truePeakDbfs": 0.8,
    "keyConfidence": 0.221287438776809,
    "vocalFeatures": {
      "method": "autocorrelation_voiced_periodicity",
      "status": "signal_diagnostics_only",
      "labelBasis": "Section boundaries use windowed spectral-flux novelty, RMS level changes, chroma movement and vocal-band activity changes. Labels use track position and repeated-section similarity; all labels are provisional.",
      "provenance": "SIGNAL_DERIVED_NO_STEM_WORKER",
      "limitations": [
        "Vocal-band activity and 70–500 Hz F0 candidates are inferred from the mixed uploaded master; this is not proof of human vocals, and instruments can produce similar energy and periodicity.",
        "No source separation or human-voice classifier is used; singing versus rap, lead versus backing, singer count, lyrics and delivery quality are not determined.",
        "Arrangement labels and transition triggers are deterministic provisional hypotheses and require human listening confirmation."
      ],
      "sampledFrames": 512,
      "schemaVersion": "1.0.0",
      "voicePresence": "undetermined",
      "analysisReason": "Percentage counts windows exceeding provisional 250–3500 Hz band-salience and spectral-harmonicity thresholds; it is not a calibrated probability of human vocals.",
      "analysisStatus": "MEASURED_SIGNAL",
      "periodicFrames": 205,
      "vocalF0RangeHz": {
        "p10": 95.5,
        "p90": 276.3
      },
      "vocalMedianF0Hz": 174.7,
      "inferredSections": [
        {
          "index": 1,
          "label": "Intro",
          "endSeconds": 2.474666666666667,
          "provisional": true,
          "startSeconds": 0
        },
        {
          "index": 2,
          "label": "Verse 1",
          "endSeconds": 9.045333333333334,
          "provisional": true,
          "startSeconds": 2.474666666666667
        },
        {
          "index": 3,
          "label": "Chorus",
          "endSeconds": 19.882666666666665,
          "provisional": true,
          "startSeconds": 9.045333333333334
        },
        {
          "index": 4,
          "label": "Final chorus",
          "endSeconds": 25.344,
          "provisional": true,
          "startSeconds": 19.882666666666665
        },
        {
          "index": 5,
          "label": "Final chorus",
          "endSeconds": 31.232,
          "provisional": true,
          "startSeconds": 25.344
        },
        {
          "index": 6,
          "label": "Final chorus",
          "endSeconds": 40.27733333333333,
          "provisional": true,
          "startSeconds": 31.232
        },
        {
          "index": 7,
          "label": "Bridge",
          "endSeconds": 50.26133333333333,
          "provisional": true,
          "startSeconds": 40.27733333333333
        },
        {
          "index": 8,
          "label": "Bridge",
          "endSeconds": 55.97866666666667,
          "provisional": true,
          "startSeconds": 50.26133333333333
        },
        {
          "index": 9,
          "label": "Final chorus",
          "endSeconds": 65.536,
          "provisional": true,
          "startSeconds": 55.97866666666667
        },
        {
          "index": 10,
          "label": "Final chorus",
          "endSeconds": 78.67733333333334,
          "provisional": true,
          "startSeconds": 65.536
        },
        {
          "index": 11,
          "label": "Final chorus",
          "endSeconds": 86.272,
          "provisional": true,
          "startSeconds": 78.67733333333334
        },
        {
          "index": 12,
          "label": "Final chorus",
          "endSeconds": 94.03733333333334,
          "provisional": true,
          "startSeconds": 86.272
        },
        {
          "index": 13,
          "label": "Bridge",
          "endSeconds": 99.15733333333333,
          "provisional": true,
          "startSeconds": 94.03733333333334
        },
        {
          "index": 14,
          "label": "Bridge",
          "endSeconds": 113.57866666666666,
          "provisional": true,
          "startSeconds": 99.15733333333333
        },
        {
          "index": 15,
          "label": "Bridge",
          "endSeconds": 122.70933333333333,
          "provisional": true,
          "startSeconds": 113.57866666666666
        },
        {
          "index": 16,
          "label": "Bridge",
          "endSeconds": 127.82933333333334,
          "provisional": true,
          "startSeconds": 122.70933333333333
        },
        {
          "index": 17,
          "label": "Bridge",
          "endSeconds": 137.55733333333333,
          "provisional": true,
          "startSeconds": 127.82933333333334
        },
        {
          "index": 18,
          "label": "Bridge",
          "endSeconds": 146.26133333333334,
          "provisional": true,
          "startSeconds": 137.55733333333333
        },
        {
          "index": 19,
          "label": "Bridge",
          "endSeconds": 151.97866666666667,
          "provisional": true,
          "startSeconds": 146.26133333333334
        },
        {
          "index": 20,
          "label": "Final chorus",
          "endSeconds": 161.536,
          "provisional": true,
          "startSeconds": 151.97866666666667
        },
        {
          "index": 21,
          "label": "Final chorus",
          "endSeconds": 171.008,
          "provisional": true,
          "startSeconds": 161.536
        },
        {
          "index": 22,
          "label": "Final chorus",
          "endSeconds": 184.23466666666667,
          "provisional": true,
          "startSeconds": 171.008
        },
        {
          "index": 23,
          "label": "Final chorus",
          "endSeconds": 189.952,
          "provisional": true,
          "startSeconds": 184.23466666666667
        },
        {
          "index": 24,
          "label": "Outro",
          "endSeconds": 192.048,
          "provisional": true,
          "startSeconds": 189.952
        }
      ],
      "vocalPresencePct": 41.4,
      "activeWindowCount": 931,
      "lowerFundamentalHz": 87.84886217260626,
      "upperFundamentalHz": 287.2376630743051,
      "analysisWindowCount": 2249,
      "detectedTransitions": [
        {
          "id": "T1",
          "reason": "Energy drop",
          "toLabel": "Verse 1",
          "fromLabel": "Intro",
          "timestampSeconds": 2.474666666666667
        },
        {
          "id": "T2",
          "reason": "Energy rise",
          "toLabel": "Chorus",
          "fromLabel": "Verse 1",
          "timestampSeconds": 9.045333333333334
        },
        {
          "id": "T3",
          "reason": "Energy drop",
          "toLabel": "Final chorus",
          "fromLabel": "Chorus",
          "timestampSeconds": 19.882666666666665
        },
        {
          "id": "T4",
          "reason": "Energy rise",
          "toLabel": "Final chorus",
          "fromLabel": "Final chorus",
          "timestampSeconds": 25.344
        },
        {
          "id": "T5",
          "reason": "Energy drop",
          "toLabel": "Final chorus",
          "fromLabel": "Final chorus",
          "timestampSeconds": 31.232
        },
        {
          "id": "T6",
          "reason": "Energy drop",
          "toLabel": "Bridge",
          "fromLabel": "Final chorus",
          "timestampSeconds": 40.27733333333333
        },
        {
          "id": "T7",
          "reason": "Energy rise",
          "toLabel": "Bridge",
          "fromLabel": "Bridge",
          "timestampSeconds": 50.26133333333333
        },
        {
          "id": "T8",
          "reason": "Energy rise",
          "toLabel": "Final chorus",
          "fromLabel": "Bridge",
          "timestampSeconds": 55.97866666666667
        },
        {
          "id": "T9",
          "reason": "Energy rise",
          "toLabel": "Final chorus",
          "fromLabel": "Final chorus",
          "timestampSeconds": 65.536
        },
        {
          "id": "T10",
          "reason": "Energy drop",
          "toLabel": "Final chorus",
          "fromLabel": "Final chorus",
          "timestampSeconds": 78.67733333333334
        },
        {
          "id": "T11",
          "reason": "Energy rise",
          "toLabel": "Final chorus",
          "fromLabel": "Final chorus",
          "timestampSeconds": 86.272
        },
        {
          "id": "T12",
          "reason": "Energy rise",
          "toLabel": "Bridge",
          "fromLabel": "Final chorus",
          "timestampSeconds": 94.03733333333334
        },
        {
          "id": "T13",
          "reason": "Energy rise",
          "toLabel": "Bridge",
          "fromLabel": "Bridge",
          "timestampSeconds": 99.15733333333333
        },
        {
          "id": "T14",
          "reason": "Energy rise",
          "toLabel": "Bridge",
          "fromLabel": "Bridge",
          "timestampSeconds": 113.57866666666666
        },
        {
          "id": "T15",
          "reason": "Energy rise",
          "toLabel": "Bridge",
          "fromLabel": "Bridge",
          "timestampSeconds": 122.70933333333333
        },
        {
          "id": "T16",
          "reason": "Energy drop",
          "toLabel": "Bridge",
          "fromLabel": "Bridge",
          "timestampSeconds": 127.82933333333334
        },
        {
          "id": "T17",
          "reason": "Energy rise",
          "toLabel": "Bridge",
          "fromLabel": "Bridge",
          "timestampSeconds": 137.55733333333333
        },
        {
          "id": "T18",
          "reason": "Energy rise",
          "toLabel": "Bridge",
          "fromLabel": "Bridge",
          "timestampSeconds": 146.26133333333334
        },
        {
          "id": "T19",
          "reason": "Energy rise",
          "toLabel": "Final chorus",
          "fromLabel": "Bridge",
          "timestampSeconds": 151.97866666666667
        },
        {
          "id": "T20",
          "reason": "Energy rise",
          "toLabel": "Final chorus",
          "fromLabel": "Final chorus",
          "timestampSeconds": 161.536
        },
        {
          "id": "T21",
          "reason": "Energy drop",
          "toLabel": "Final chorus",
          "fromLabel": "Final chorus",
          "timestampSeconds": 171.008
        },
        {
          "id": "T22",
          "reason": "Energy drop",
          "toLabel": "Final chorus",
          "fromLabel": "Final chorus",
          "timestampSeconds": 184.23466666666667
        },
        {
          "id": "T23",
          "reason": "Energy rise",
          "toLabel": "Outro",
          "fromLabel": "Final chorus",
          "timestampSeconds": 189.952
        }
      ],
      "medianFundamentalHz": 179.1044776119403,
      "vocalActivityStatus": "SIGNAL_ACTIVITY_DETECTED",
      "vocalBandEnergyDbfs": -20.1,
      "vocalActivityIntervals": [
        {
          "endSeconds": 2.986666666666667,
          "startSeconds": 0
        },
        {
          "endSeconds": 3.584,
          "startSeconds": 3.2426666666666666
        },
        {
          "endSeconds": 4.010666666666666,
          "startSeconds": 3.6693333333333333
        },
        {
          "endSeconds": 4.352,
          "startSeconds": 4.096
        },
        {
          "endSeconds": 5.290666666666667,
          "startSeconds": 4.693333333333333
        },
        {
          "endSeconds": 6.741333333333333,
          "startSeconds": 5.717333333333333
        },
        {
          "endSeconds": 7.168,
          "startSeconds": 6.912
        },
        {
          "endSeconds": 7.765333333333333,
          "startSeconds": 7.594666666666667
        },
        {
          "endSeconds": 8.533333333333333,
          "startSeconds": 8.021333333333333
        },
        {
          "endSeconds": 8.96,
          "startSeconds": 8.789333333333333
        },
        {
          "endSeconds": 15.104,
          "startSeconds": 9.216
        },
        {
          "endSeconds": 16.72533333333333,
          "startSeconds": 15.274666666666667
        },
        {
          "endSeconds": 17.322666666666667,
          "startSeconds": 16.810666666666666
        },
        {
          "endSeconds": 19.11466666666667,
          "startSeconds": 17.493333333333332
        },
        {
          "endSeconds": 20.309333333333335,
          "startSeconds": 19.2
        },
        {
          "endSeconds": 20.82133333333333,
          "startSeconds": 20.394666666666666
        },
        {
          "endSeconds": 21.589333333333332,
          "startSeconds": 20.906666666666666
        },
        {
          "endSeconds": 21.845333333333333,
          "startSeconds": 21.674666666666667
        },
        {
          "endSeconds": 22.357333333333333,
          "startSeconds": 22.186666666666667
        },
        {
          "endSeconds": 23.21066666666667,
          "startSeconds": 22.442666666666668
        },
        {
          "endSeconds": 23.637333333333334,
          "startSeconds": 23.296
        },
        {
          "endSeconds": 25.856,
          "startSeconds": 23.722666666666665
        },
        {
          "endSeconds": 27.904,
          "startSeconds": 26.112
        },
        {
          "endSeconds": 28.330666666666666,
          "startSeconds": 28.16
        },
        {
          "endSeconds": 28.75733333333333,
          "startSeconds": 28.501333333333335
        },
        {
          "endSeconds": 29.098666666666666,
          "startSeconds": 28.842666666666666
        },
        {
          "endSeconds": 29.952,
          "startSeconds": 29.184
        },
        {
          "endSeconds": 30.208,
          "startSeconds": 30.037333333333333
        },
        {
          "endSeconds": 30.72,
          "startSeconds": 30.464
        },
        {
          "endSeconds": 31.573333333333334,
          "startSeconds": 30.890666666666668
        },
        {
          "endSeconds": 32.68266666666667,
          "startSeconds": 31.744
        },
        {
          "endSeconds": 33.19466666666667,
          "startSeconds": 33.024
        },
        {
          "endSeconds": 33.536,
          "startSeconds": 33.28
        },
        {
          "endSeconds": 34.048,
          "startSeconds": 33.62133333333333
        },
        {
          "endSeconds": 34.304,
          "startSeconds": 34.13333333333333
        },
        {
          "endSeconds": 35.157333333333334,
          "startSeconds": 34.56
        },
        {
          "endSeconds": 35.84,
          "startSeconds": 35.328
        },
        {
          "endSeconds": 36.437333333333335,
          "startSeconds": 36.181333333333335
        },
        {
          "endSeconds": 37.376,
          "startSeconds": 36.608
        },
        {
          "endSeconds": 38.31466666666667,
          "startSeconds": 37.461333333333336
        },
        {
          "endSeconds": 38.82666666666667,
          "startSeconds": 38.4
        },
        {
          "endSeconds": 39.25333333333333,
          "startSeconds": 38.912
        },
        {
          "endSeconds": 40.27733333333333,
          "startSeconds": 40.10666666666667
        },
        {
          "endSeconds": 41.04533333333333,
          "startSeconds": 40.87466666666667
        },
        {
          "endSeconds": 41.64266666666666,
          "startSeconds": 41.38666666666666
        },
        {
          "endSeconds": 41.984,
          "startSeconds": 41.81333333333333
        },
        {
          "endSeconds": 43.178666666666665,
          "startSeconds": 42.496
        },
        {
          "endSeconds": 43.605333333333334,
          "startSeconds": 43.264
        },
        {
          "endSeconds": 44.373333333333335,
          "startSeconds": 44.117333333333335
        },
        {
          "endSeconds": 45.056,
          "startSeconds": 44.885333333333335
        },
        {
          "endSeconds": 45.73866666666667,
          "startSeconds": 45.397333333333336
        },
        {
          "endSeconds": 46.336,
          "startSeconds": 46.165333333333336
        },
        {
          "endSeconds": 46.76266666666667,
          "startSeconds": 46.592
        },
        {
          "endSeconds": 47.616,
          "startSeconds": 47.36
        },
        {
          "endSeconds": 47.872,
          "startSeconds": 47.70133333333333
        },
        {
          "endSeconds": 48.46933333333333,
          "startSeconds": 47.95733333333333
        },
        {
          "endSeconds": 49.23733333333333,
          "startSeconds": 48.72533333333333
        },
        {
          "endSeconds": 49.92,
          "startSeconds": 49.74933333333333
        },
        {
          "endSeconds": 50.26133333333333,
          "startSeconds": 50.090666666666664
        },
        {
          "endSeconds": 50.602666666666664,
          "startSeconds": 50.346666666666664
        },
        {
          "endSeconds": 51.541333333333334,
          "startSeconds": 51.370666666666665
        },
        {
          "endSeconds": 53.16266666666667,
          "startSeconds": 52.138666666666666
        },
        {
          "endSeconds": 53.67466666666667,
          "startSeconds": 53.333333333333336
        },
        {
          "endSeconds": 54.69866666666667,
          "startSeconds": 54.528
        },
        {
          "endSeconds": 55.12533333333333,
          "startSeconds": 54.86933333333333
        },
        {
          "endSeconds": 55.63733333333333,
          "startSeconds": 55.46666666666667
        },
        {
          "endSeconds": 56.40533333333333,
          "startSeconds": 56.14933333333333
        },
        {
          "endSeconds": 56.832,
          "startSeconds": 56.66133333333333
        },
        {
          "endSeconds": 57.51466666666666,
          "startSeconds": 56.91733333333333
        },
        {
          "endSeconds": 58.19733333333333,
          "startSeconds": 57.6
        },
        {
          "endSeconds": 58.965333333333334,
          "startSeconds": 58.794666666666664
        },
        {
          "endSeconds": 59.221333333333334,
          "startSeconds": 59.050666666666665
        },
        {
          "endSeconds": 59.904,
          "startSeconds": 59.648
        },
        {
          "endSeconds": 60.416,
          "startSeconds": 59.989333333333335
        },
        {
          "endSeconds": 61.61066666666667,
          "startSeconds": 61.013333333333335
        },
        {
          "endSeconds": 61.952,
          "startSeconds": 61.781333333333336
        },
        {
          "endSeconds": 62.976,
          "startSeconds": 62.037333333333336
        },
        {
          "endSeconds": 64.256,
          "startSeconds": 64.08533333333334
        },
        {
          "endSeconds": 64.768,
          "startSeconds": 64.512
        },
        {
          "endSeconds": 65.19466666666666,
          "startSeconds": 64.85333333333334
        },
        {
          "endSeconds": 65.96266666666666,
          "startSeconds": 65.792
        },
        {
          "endSeconds": 66.38933333333334,
          "startSeconds": 66.13333333333334
        },
        {
          "endSeconds": 67.072,
          "startSeconds": 66.56
        },
        {
          "endSeconds": 67.75466666666667,
          "startSeconds": 67.15733333333333
        },
        {
          "endSeconds": 68.608,
          "startSeconds": 68.18133333333333
        },
        {
          "endSeconds": 69.97333333333333,
          "startSeconds": 69.29066666666667
        },
        {
          "endSeconds": 70.48533333333333,
          "startSeconds": 70.31466666666667
        },
        {
          "endSeconds": 70.74133333333333,
          "startSeconds": 70.57066666666667
        },
        {
          "endSeconds": 71.25333333333333,
          "startSeconds": 71.08266666666667
        },
        {
          "endSeconds": 71.50933333333333,
          "startSeconds": 71.33866666666667
        },
        {
          "endSeconds": 71.936,
          "startSeconds": 71.59466666666667
        },
        {
          "endSeconds": 72.61866666666667,
          "startSeconds": 72.02133333333333
        },
        {
          "endSeconds": 72.87466666666667,
          "startSeconds": 72.704
        },
        {
          "endSeconds": 73.472,
          "startSeconds": 73.216
        },
        {
          "endSeconds": 73.89866666666667,
          "startSeconds": 73.728
        },
        {
          "endSeconds": 74.32533333333333,
          "startSeconds": 74.06933333333333
        },
        {
          "endSeconds": 74.66666666666667,
          "startSeconds": 74.41066666666667
        },
        {
          "endSeconds": 75.264,
          "startSeconds": 75.09333333333333
        },
        {
          "endSeconds": 75.52,
          "startSeconds": 75.34933333333333
        },
        {
          "endSeconds": 76.032,
          "startSeconds": 75.86133333333333
        },
        {
          "endSeconds": 76.288,
          "startSeconds": 76.11733333333333
        },
        {
          "endSeconds": 76.71466666666667,
          "startSeconds": 76.45866666666667
        },
        {
          "endSeconds": 77.22666666666667,
          "startSeconds": 76.8
        },
        {
          "endSeconds": 77.824,
          "startSeconds": 77.312
        },
        {
          "endSeconds": 78.67733333333334,
          "startSeconds": 77.99466666666666
        },
        {
          "endSeconds": 79.95733333333334,
          "startSeconds": 79.18933333333334
        },
        {
          "endSeconds": 81.49333333333334,
          "startSeconds": 80.04266666666666
        },
        {
          "endSeconds": 82.688,
          "startSeconds": 81.57866666666666
        },
        {
          "endSeconds": 83.54133333333333,
          "startSeconds": 82.77333333333333
        },
        {
          "endSeconds": 83.88266666666667,
          "startSeconds": 83.62666666666667
        },
        {
          "endSeconds": 84.992,
          "startSeconds": 83.968
        },
        {
          "endSeconds": 85.93066666666667,
          "startSeconds": 85.16266666666667
        },
        {
          "endSeconds": 86.272,
          "startSeconds": 86.10133333333333
        },
        {
          "endSeconds": 87.12533333333333,
          "startSeconds": 86.35733333333333
        },
        {
          "endSeconds": 87.97866666666667,
          "startSeconds": 87.552
        },
        {
          "endSeconds": 88.32,
          "startSeconds": 88.064
        },
        {
          "endSeconds": 89.25866666666667,
          "startSeconds": 88.74666666666667
        },
        {
          "endSeconds": 89.94133333333333,
          "startSeconds": 89.42933333333333
        },
        {
          "endSeconds": 90.19733333333333,
          "startSeconds": 90.02666666666667
        },
        {
          "endSeconds": 91.648,
          "startSeconds": 90.28266666666667
        },
        {
          "endSeconds": 93.09866666666667,
          "startSeconds": 91.73333333333333
        },
        {
          "endSeconds": 93.952,
          "startSeconds": 93.52533333333334
        },
        {
          "endSeconds": 95.57333333333334,
          "startSeconds": 94.208
        },
        {
          "endSeconds": 95.91466666666666,
          "startSeconds": 95.65866666666666
        },
        {
          "endSeconds": 96.85333333333334,
          "startSeconds": 96.68266666666666
        },
        {
          "endSeconds": 97.62133333333334,
          "startSeconds": 97.45066666666666
        },
        {
          "endSeconds": 97.87733333333334,
          "startSeconds": 97.70666666666666
        },
        {
          "endSeconds": 98.304,
          "startSeconds": 98.048
        },
        {
          "endSeconds": 98.816,
          "startSeconds": 98.38933333333334
        },
        {
          "endSeconds": 99.15733333333333,
          "startSeconds": 98.90133333333333
        },
        {
          "endSeconds": 100.01066666666667,
          "startSeconds": 99.84
        },
        {
          "endSeconds": 100.26666666666667,
          "startSeconds": 100.096
        },
        {
          "endSeconds": 100.69333333333333,
          "startSeconds": 100.52266666666667
        },
        {
          "endSeconds": 101.20533333333333,
          "startSeconds": 100.94933333333333
        },
        {
          "endSeconds": 102.4,
          "startSeconds": 102.22933333333333
        },
        {
          "endSeconds": 102.656,
          "startSeconds": 102.48533333333333
        },
        {
          "endSeconds": 103.59466666666667,
          "startSeconds": 102.912
        },
        {
          "endSeconds": 103.936,
          "startSeconds": 103.76533333333333
        },
        {
          "endSeconds": 104.36266666666667,
          "startSeconds": 104.192
        },
        {
          "endSeconds": 104.78933333333333,
          "startSeconds": 104.61866666666667
        },
        {
          "endSeconds": 105.13066666666667,
          "startSeconds": 104.96
        },
        {
          "endSeconds": 106.06933333333333,
          "startSeconds": 105.30133333333333
        },
        {
          "endSeconds": 107.52,
          "startSeconds": 107.34933333333333
        },
        {
          "endSeconds": 108.37333333333333,
          "startSeconds": 107.69066666666667
        },
        {
          "endSeconds": 108.71466666666667,
          "startSeconds": 108.544
        },
        {
          "endSeconds": 109.14133333333334,
          "startSeconds": 108.97066666666667
        },
        {
          "endSeconds": 109.90933333333334,
          "startSeconds": 109.73866666666666
        },
        {
          "endSeconds": 110.592,
          "startSeconds": 110.42133333333334
        },
        {
          "endSeconds": 112.29866666666666,
          "startSeconds": 112.128
        },
        {
          "endSeconds": 112.72533333333334,
          "startSeconds": 112.46933333333334
        },
        {
          "endSeconds": 113.06666666666666,
          "startSeconds": 112.81066666666666
        },
        {
          "endSeconds": 114.432,
          "startSeconds": 114.26133333333334
        },
        {
          "endSeconds": 115.62666666666667,
          "startSeconds": 114.85866666666666
        },
        {
          "endSeconds": 116.05333333333333,
          "startSeconds": 115.712
        },
        {
          "endSeconds": 116.82133333333333,
          "startSeconds": 116.65066666666667
        },
        {
          "endSeconds": 117.76,
          "startSeconds": 116.90666666666667
        },
        {
          "endSeconds": 118.272,
          "startSeconds": 118.10133333333333
        },
        {
          "endSeconds": 118.784,
          "startSeconds": 118.61333333333333
        },
        {
          "endSeconds": 119.552,
          "startSeconds": 119.296
        },
        {
          "endSeconds": 119.808,
          "startSeconds": 119.63733333333333
        },
        {
          "endSeconds": 120.40533333333333,
          "startSeconds": 119.97866666666667
        },
        {
          "endSeconds": 121.088,
          "startSeconds": 120.91733333333333
        },
        {
          "endSeconds": 121.856,
          "startSeconds": 121.68533333333333
        },
        {
          "endSeconds": 122.624,
          "startSeconds": 122.112
        },
        {
          "endSeconds": 123.136,
          "startSeconds": 122.96533333333333
        },
        {
          "endSeconds": 123.56266666666667,
          "startSeconds": 123.392
        },
        {
          "endSeconds": 123.98933333333333,
          "startSeconds": 123.648
        },
        {
          "endSeconds": 124.33066666666667,
          "startSeconds": 124.16
        },
        {
          "endSeconds": 124.672,
          "startSeconds": 124.50133333333333
        },
        {
          "endSeconds": 125.09866666666667,
          "startSeconds": 124.75733333333334
        },
        {
          "endSeconds": 125.952,
          "startSeconds": 125.61066666666666
        },
        {
          "endSeconds": 126.72,
          "startSeconds": 126.54933333333334
        },
        {
          "endSeconds": 127.40266666666666,
          "startSeconds": 126.89066666666666
        },
        {
          "endSeconds": 128.34133333333332,
          "startSeconds": 128.17066666666668
        },
        {
          "endSeconds": 129.536,
          "startSeconds": 128.93866666666668
        },
        {
          "endSeconds": 130.13333333333333,
          "startSeconds": 129.62133333333333
        },
        {
          "endSeconds": 131.24266666666668,
          "startSeconds": 131.072
        },
        {
          "endSeconds": 131.49866666666668,
          "startSeconds": 131.328
        },
        {
          "endSeconds": 131.92533333333333,
          "startSeconds": 131.66933333333333
        },
        {
          "endSeconds": 132.26666666666668,
          "startSeconds": 132.01066666666668
        },
        {
          "endSeconds": 132.864,
          "startSeconds": 132.69333333333333
        },
        {
          "endSeconds": 133.632,
          "startSeconds": 133.46133333333333
        },
        {
          "endSeconds": 133.888,
          "startSeconds": 133.71733333333333
        },
        {
          "endSeconds": 134.31466666666665,
          "startSeconds": 134.05866666666665
        },
        {
          "endSeconds": 134.74133333333333,
          "startSeconds": 134.4
        },
        {
          "endSeconds": 135.25333333333333,
          "startSeconds": 134.912
        },
        {
          "endSeconds": 136.02133333333333,
          "startSeconds": 135.85066666666665
        },
        {
          "endSeconds": 136.448,
          "startSeconds": 136.10666666666665
        },
        {
          "endSeconds": 137.984,
          "startSeconds": 137.728
        },
        {
          "endSeconds": 138.752,
          "startSeconds": 138.496
        },
        {
          "endSeconds": 139.60533333333333,
          "startSeconds": 138.83733333333333
        },
        {
          "endSeconds": 139.86133333333333,
          "startSeconds": 139.69066666666666
        },
        {
          "endSeconds": 140.37333333333333,
          "startSeconds": 140.032
        },
        {
          "endSeconds": 141.824,
          "startSeconds": 141.39733333333334
        },
        {
          "endSeconds": 142.336,
          "startSeconds": 142.16533333333334
        },
        {
          "endSeconds": 142.76266666666666,
          "startSeconds": 142.592
        },
        {
          "endSeconds": 143.18933333333334,
          "startSeconds": 143.01866666666666
        },
        {
          "endSeconds": 143.53066666666666,
          "startSeconds": 143.36
        },
        {
          "endSeconds": 144.384,
          "startSeconds": 143.95733333333334
        },
        {
          "endSeconds": 145.152,
          "startSeconds": 144.55466666666666
        },
        {
          "endSeconds": 145.92,
          "startSeconds": 145.74933333333334
        },
        {
          "endSeconds": 146.60266666666666,
          "startSeconds": 146.34666666666666
        },
        {
          "endSeconds": 147.54133333333334,
          "startSeconds": 147.37066666666666
        },
        {
          "endSeconds": 149.16266666666667,
          "startSeconds": 148.13866666666667
        },
        {
          "endSeconds": 149.67466666666667,
          "startSeconds": 149.33333333333334
        },
        {
          "endSeconds": 150.69866666666667,
          "startSeconds": 150.528
        },
        {
          "endSeconds": 151.12533333333334,
          "startSeconds": 150.86933333333334
        },
        {
          "endSeconds": 152.32,
          "startSeconds": 152.14933333333335
        },
        {
          "endSeconds": 152.832,
          "startSeconds": 152.66133333333335
        },
        {
          "endSeconds": 153.088,
          "startSeconds": 152.91733333333335
        },
        {
          "endSeconds": 153.51466666666667,
          "startSeconds": 153.25866666666667
        },
        {
          "endSeconds": 154.19733333333335,
          "startSeconds": 153.6
        },
        {
          "endSeconds": 154.45333333333335,
          "startSeconds": 154.28266666666667
        },
        {
          "endSeconds": 155.22133333333332,
          "startSeconds": 154.79466666666667
        },
        {
          "endSeconds": 155.904,
          "startSeconds": 155.73333333333332
        },
        {
          "endSeconds": 156.416,
          "startSeconds": 155.98933333333332
        },
        {
          "endSeconds": 156.84266666666667,
          "startSeconds": 156.58666666666667
        },
        {
          "endSeconds": 157.61066666666667,
          "startSeconds": 157.01333333333332
        },
        {
          "endSeconds": 158.37866666666667,
          "startSeconds": 157.78133333333332
        },
        {
          "endSeconds": 158.976,
          "startSeconds": 158.464
        },
        {
          "endSeconds": 159.744,
          "startSeconds": 159.31733333333332
        },
        {
          "endSeconds": 160.256,
          "startSeconds": 160.08533333333332
        },
        {
          "endSeconds": 161.19466666666668,
          "startSeconds": 160.512
        },
        {
          "endSeconds": 161.96266666666668,
          "startSeconds": 161.792
        },
        {
          "endSeconds": 162.38933333333333,
          "startSeconds": 162.048
        },
        {
          "endSeconds": 163.072,
          "startSeconds": 162.56
        },
        {
          "endSeconds": 163.75466666666668,
          "startSeconds": 163.15733333333333
        },
        {
          "endSeconds": 164.608,
          "startSeconds": 164.18133333333333
        },
        {
          "endSeconds": 165.97333333333333,
          "startSeconds": 165.29066666666668
        },
        {
          "endSeconds": 166.48533333333333,
          "startSeconds": 166.31466666666665
        },
        {
          "endSeconds": 167.50933333333333,
          "startSeconds": 166.57066666666665
        },
        {
          "endSeconds": 167.936,
          "startSeconds": 167.59466666666665
        },
        {
          "endSeconds": 168.192,
          "startSeconds": 168.02133333333333
        },
        {
          "endSeconds": 168.61866666666666,
          "startSeconds": 168.27733333333333
        },
        {
          "endSeconds": 169.13066666666666,
          "startSeconds": 168.704
        },
        {
          "endSeconds": 169.472,
          "startSeconds": 169.216
        },
        {
          "endSeconds": 169.89866666666666,
          "startSeconds": 169.728
        },
        {
          "endSeconds": 170.32533333333333,
          "startSeconds": 170.06933333333333
        },
        {
          "endSeconds": 170.83733333333333,
          "startSeconds": 170.41066666666666
        },
        {
          "endSeconds": 171.264,
          "startSeconds": 171.09333333333333
        },
        {
          "endSeconds": 171.52,
          "startSeconds": 171.34933333333333
        },
        {
          "endSeconds": 172.032,
          "startSeconds": 171.86133333333333
        },
        {
          "endSeconds": 172.288,
          "startSeconds": 172.11733333333333
        },
        {
          "endSeconds": 173.22666666666666,
          "startSeconds": 172.45866666666666
        },
        {
          "endSeconds": 173.73866666666666,
          "startSeconds": 173.48266666666666
        },
        {
          "endSeconds": 174.42133333333334,
          "startSeconds": 174.25066666666666
        },
        {
          "endSeconds": 175.616,
          "startSeconds": 174.50666666666666
        },
        {
          "endSeconds": 176.04266666666666,
          "startSeconds": 175.78666666666666
        },
        {
          "endSeconds": 176.384,
          "startSeconds": 176.21333333333334
        },
        {
          "endSeconds": 176.81066666666666,
          "startSeconds": 176.64
        },
        {
          "endSeconds": 177.57866666666666,
          "startSeconds": 176.98133333333334
        },
        {
          "endSeconds": 178.00533333333334,
          "startSeconds": 177.74933333333334
        },
        {
          "endSeconds": 178.51733333333334,
          "startSeconds": 178.26133333333334
        },
        {
          "endSeconds": 180.39466666666667,
          "startSeconds": 179.28533333333334
        },
        {
          "endSeconds": 180.82133333333334,
          "startSeconds": 180.65066666666667
        },
        {
          "endSeconds": 181.16266666666667,
          "startSeconds": 180.992
        },
        {
          "endSeconds": 182.016,
          "startSeconds": 181.76
        },
        {
          "endSeconds": 182.86933333333334,
          "startSeconds": 182.10133333333334
        },
        {
          "endSeconds": 183.296,
          "startSeconds": 183.12533333333334
        },
        {
          "endSeconds": 184.064,
          "startSeconds": 183.89333333333335
        },
        {
          "endSeconds": 184.40533333333335,
          "startSeconds": 184.14933333333335
        },
        {
          "endSeconds": 185.17333333333335,
          "startSeconds": 184.49066666666667
        },
        {
          "endSeconds": 185.42933333333335,
          "startSeconds": 185.25866666666667
        },
        {
          "endSeconds": 186.02666666666667,
          "startSeconds": 185.77066666666667
        },
        {
          "endSeconds": 186.45333333333335,
          "startSeconds": 186.28266666666667
        },
        {
          "endSeconds": 187.56266666666667,
          "startSeconds": 186.53866666666667
        },
        {
          "endSeconds": 188.16,
          "startSeconds": 187.81866666666667
        },
        {
          "endSeconds": 188.84266666666667,
          "startSeconds": 188.672
        },
        {
          "endSeconds": 189.52533333333332,
          "startSeconds": 188.928
        },
        {
          "endSeconds": 190.72,
          "startSeconds": 190.29333333333332
        },
        {
          "endSeconds": 191.232,
          "startSeconds": 191.06133333333332
        },
        {
          "endSeconds": 192,
          "startSeconds": 191.31733333333332
        }
      ],
      "periodicityActivityRatio": 0.4004
    },
    "alternateTempo": 50,
    "rhythmFeatures": {
      "bpm": null,
      "method": "high_frequency_transient_autocorrelation",
      "status": "insufficient_evidence",
      "confidence": 0.2499,
      "tempoVerdict": {
        "vote_share": 0.6661,
        "explanation": "Tempo remains a candidate because transient prominence is below threshold; half-time or double-time interpretations remain materially supported.",
        "reason_codes": [
          "LOW_TRANSIENT_PROMINENCE",
          "OCTAVE_METRICAL_AMBIGUITY"
        ],
        "raw_candidates": [
          {
            "bpm": 145,
            "weight": 0.017136,
            "prominence": 0,
            "window_index": 0
          },
          {
            "bpm": 219,
            "weight": 0.012804,
            "prominence": 0,
            "window_index": 0
          },
          {
            "bpm": 223,
            "weight": 0.012804,
            "prominence": 0,
            "window_index": 0
          },
          {
            "bpm": 61,
            "weight": 0.012588,
            "prominence": 0,
            "window_index": 0
          },
          {
            "bpm": 124,
            "weight": 0.012282,
            "prominence": 0,
            "window_index": 0
          },
          {
            "bpm": 73,
            "weight": 0.007346,
            "prominence": 0,
            "window_index": 0
          },
          {
            "bpm": 50,
            "weight": 0.093145,
            "prominence": 0.1,
            "window_index": 1
          },
          {
            "bpm": 197,
            "weight": 0.07951,
            "prominence": 0.1,
            "window_index": 1
          },
          {
            "bpm": 201,
            "weight": 0.07951,
            "prominence": 0.1,
            "window_index": 1
          },
          {
            "bpm": 211,
            "weight": 0.064725,
            "prominence": 0.1,
            "window_index": 1
          },
          {
            "bpm": 215,
            "weight": 0.064725,
            "prominence": 0.1,
            "window_index": 1
          },
          {
            "bpm": 100,
            "weight": 0.058626,
            "prominence": 0.1,
            "window_index": 1
          },
          {
            "bpm": 50,
            "weight": 0.289497,
            "prominence": 0.3,
            "window_index": 2
          },
          {
            "bpm": 197,
            "weight": 0.183514,
            "prominence": 0.2,
            "window_index": 2
          },
          {
            "bpm": 201,
            "weight": 0.183514,
            "prominence": 0.2,
            "window_index": 2
          },
          {
            "bpm": 40,
            "weight": 0.180431,
            "prominence": 0.2,
            "window_index": 2
          },
          {
            "bpm": 67,
            "weight": 0.164553,
            "prominence": 0.2,
            "window_index": 2
          },
          {
            "bpm": 100,
            "weight": 0.10278,
            "prominence": 0.1,
            "window_index": 2
          },
          {
            "bpm": 150,
            "weight": 0.072727,
            "prominence": 0.1,
            "window_index": 2
          },
          {
            "bpm": 50,
            "weight": 0.42351,
            "prominence": 0.4,
            "window_index": 3
          },
          {
            "bpm": 197,
            "weight": 0.251542,
            "prominence": 0.3,
            "window_index": 3
          },
          {
            "bpm": 201,
            "weight": 0.251542,
            "prominence": 0.3,
            "window_index": 3
          },
          {
            "bpm": 67,
            "weight": 0.225378,
            "prominence": 0.2,
            "window_index": 3
          },
          {
            "bpm": 40,
            "weight": 0.215612,
            "prominence": 0.2,
            "window_index": 3
          },
          {
            "bpm": 50,
            "weight": 0.343743,
            "prominence": 0.3,
            "window_index": 4
          },
          {
            "bpm": 197,
            "weight": 0.203714,
            "prominence": 0.2,
            "window_index": 4
          },
          {
            "bpm": 201,
            "weight": 0.203714,
            "prominence": 0.2,
            "window_index": 4
          },
          {
            "bpm": 40,
            "weight": 0.197947,
            "prominence": 0.2,
            "window_index": 4
          },
          {
            "bpm": 67,
            "weight": 0.183815,
            "prominence": 0.2,
            "window_index": 4
          },
          {
            "bpm": 50,
            "weight": 0.311817,
            "prominence": 0.3,
            "window_index": 5
          },
          {
            "bpm": 67,
            "weight": 0.189792,
            "prominence": 0.2,
            "window_index": 5
          },
          {
            "bpm": 197,
            "weight": 0.175346,
            "prominence": 0.2,
            "window_index": 5
          },
          {
            "bpm": 201,
            "weight": 0.175346,
            "prominence": 0.2,
            "window_index": 5
          },
          {
            "bpm": 40,
            "weight": 0.152606,
            "prominence": 0.2,
            "window_index": 5
          }
        ],
        "prominence_score": 0.2499,
        "runner_up_margin": 0.5169,
        "window_agreement": 0.8333,
        "confirmation_status": "CANDIDATE",
        "octave_alternatives": [
          50,
          200
        ],
        "primary_candidate_bpm": 100
      },
      "candidateBpms": [
        50,
        197,
        201,
        67,
        40,
        100,
        49,
        51
      ],
      "onsetEnvelope": [
        0.252071,
        0.597638,
        0.723425,
        0.344926,
        0.524611,
        0.665955,
        0.279669,
        0.263172,
        0.181545,
        0.31638,
        0.167232,
        0.14763,
        0.576582,
        0.54143,
        0.919207,
        0.680862,
        0.53618,
        0.76753,
        0.880516,
        0.735983,
        0.853172,
        0.564556,
        0.785733,
        0.819984,
        0.510507,
        0.970684,
        0.926198,
        0.852718,
        0.888194,
        0.384012,
        0.876776,
        0.805595,
        0.400577,
        0.905048,
        0.780409,
        0.789175,
        0.882304,
        0.509392,
        0.76387,
        0.816128,
        0.462499,
        0.743006,
        0.644819,
        0.762769,
        0.724883,
        0.46921,
        0.772095,
        0.738035,
        0.642823,
        0.812288,
        0.754582,
        0.842208,
        0.976282,
        0.482988,
        0.872963,
        0.86964,
        0.33583,
        0.869747,
        0.895435,
        0.862899,
        0.773822,
        0.382951,
        0.840892,
        0.842829,
        0.455762,
        1,
        0.541383,
        0.750012,
        0.828584,
        0.607641,
        0.834396,
        0.943001,
        0.517454,
        0.727148,
        0.666445,
        0.819557,
        0.79308,
        0.305619,
        0.945652,
        0.727784,
        0.437003,
        0.695917,
        0.733428,
        0.501156,
        0.797864,
        0.522176,
        0.810028,
        0.801458,
        0.467389,
        0.808224,
        0.946897,
        0.940983,
        0.728458,
        0.393316,
        0.753897,
        0.738931,
        0.427139,
        0.743581,
        0.759811,
        0.687368,
        0.802374,
        0.51989,
        0.745912,
        0.803923,
        0.473287,
        0.776924,
        0.630988,
        0.717138,
        0.741778,
        0.342574,
        0.752021,
        0.698213,
        0.626051,
        0.763132,
        0.743105,
        0.825133,
        0.962186,
        0.487716,
        0.805289,
        0.846584,
        0.524334,
        0.845687,
        0.871485,
        0.716165,
        0.764079,
        0.474568,
        0.906508,
        0.819978
      ],
      "alternateTempo": 50,
      "beatGridStatus": "tentative",
      "candidateScores": [
        {
          "bpm": 50,
          "score": 0.576689
        },
        {
          "bpm": 197,
          "score": 0.384614
        },
        {
          "bpm": 201,
          "score": 0.384614
        },
        {
          "bpm": 67,
          "score": 0.343331
        },
        {
          "bpm": 40,
          "score": 0.341304
        },
        {
          "bpm": 100,
          "score": 0.154086
        }
      ],
      "windowConsensus": {
        "method": "deterministic_window_bootstrap",
        "winner": "50",
        "iterations": 1000,
        "windowCount": 6,
        "observedAgreement": 0.6666666666666666,
        "lowerAgreementBound": 0.3333333333333333,
        "upperAgreementBound": 1
      },
      "abstentionReason": "Tempo remains a candidate because transient prominence is below threshold; half-time or double-time interpretations remain materially supported.",
      "beatTimesSeconds": [
        0.56,
        1.16,
        1.75,
        2.35,
        2.93,
        3.55,
        4.15,
        4.76,
        5.36,
        5.96,
        6.56,
        7.15,
        7.75,
        8.36,
        8.96,
        9.55,
        10.16,
        10.74,
        11.35,
        11.94,
        12.55,
        13.15,
        13.76,
        14.36,
        14.96,
        15.56,
        16.15,
        16.75,
        17.35,
        17.95,
        18.56,
        19.15,
        19.75,
        20.35,
        20.95,
        21.55,
        22.15,
        22.75,
        23.33,
        23.95,
        24.56,
        25.15,
        25.76,
        26.35,
        26.96,
        27.55,
        28.16,
        28.75,
        29.37,
        29.95,
        30.55,
        31.15,
        31.76,
        32.35,
        32.94,
        33.55,
        34.16,
        34.75,
        35.33,
        35.95,
        36.56,
        37.15,
        37.76,
        38.35,
        38.96,
        39.55,
        40.15,
        40.75,
        41.35,
        41.95,
        42.54,
        43.15,
        43.76,
        44.35,
        44.96,
        45.55,
        46.16,
        46.75,
        47.36,
        47.95,
        48.54,
        49.15,
        49.75,
        50.35,
        50.96,
        51.55,
        52.15,
        52.75,
        53.37,
        53.95,
        54.55,
        55.15,
        55.75,
        56.35,
        56.96,
        57.55,
        58.16,
        58.75,
        59.35,
        59.95,
        60.55,
        61.15,
        61.74,
        62.35,
        62.96,
        63.55,
        64.16,
        64.75,
        65.35,
        65.95,
        66.55,
        67.15,
        67.76,
        68.35,
        68.94,
        69.55,
        70.16,
        70.75,
        71.36,
        71.95,
        72.57,
        73.15,
        73.75,
        74.35,
        74.95,
        75.55,
        76.16,
        76.75,
        77.36,
        77.97,
        78.55,
        79.15,
        79.75,
        80.35,
        80.94,
        81.55,
        82.15,
        82.74,
        83.35,
        83.95,
        84.55,
        85.14,
        85.74,
        86.33,
        86.95,
        87.55,
        88.15,
        88.75,
        89.36,
        89.95,
        90.57,
        91.15,
        91.76,
        92.35,
        92.95,
        93.55,
        94.16,
        94.75,
        95.33,
        95.95,
        96.56,
        97.15,
        97.75,
        98.35,
        98.95,
        99.55,
        100.15,
        100.75,
        101.36,
        101.95,
        102.55,
        103.15,
        103.76,
        104.35,
        104.96,
        105.55,
        106.16,
        106.75,
        107.34,
        107.95,
        108.56,
        109.15,
        109.75,
        110.35,
        110.96,
        111.55,
        112.15,
        112.75,
        113.35,
        113.95,
        114.56,
        115.15,
        115.76,
        116.35,
        116.95,
        117.55,
        118.16,
        118.75,
        119.34,
        119.95,
        120.55,
        121.15,
        121.75,
        122.35,
        122.95,
        123.55,
        124.16,
        124.74,
        125.33,
        125.95,
        126.55,
        127.15,
        127.76,
        128.35,
        128.95,
        129.55,
        130.16,
        130.75,
        131.34,
        131.95,
        132.55,
        133.15,
        133.76,
        134.35,
        134.93,
        135.55,
        136.15,
        136.75,
        137.36,
        137.95,
        138.54,
        139.15,
        139.77,
        140.35,
        140.95,
        141.55,
        142.15,
        142.75,
        143.36,
        143.94,
        144.55,
        145.15,
        145.73,
        146.35,
        146.96,
        147.55,
        148.15,
        148.75,
        149.37,
        149.95,
        150.55,
        151.15,
        151.75,
        152.35,
        152.96,
        153.55,
        154.16,
        154.75,
        155.35,
        155.95,
        156.55,
        157.15,
        157.73,
        158.35,
        158.96,
        159.55,
        160.16,
        160.75,
        161.35,
        161.95,
        162.55,
        163.15,
        163.76,
        164.35,
        164.95,
        165.55,
        166.15,
        166.75,
        167.37,
        167.95,
        168.57,
        169.15,
        169.75,
        170.35,
        170.95,
        171.55,
        172.16,
        172.75,
        173.36,
        173.95,
        174.55,
        175.15,
        175.75,
        176.35,
        176.96,
        177.55,
        178.16,
        178.75,
        179.36,
        179.95,
        180.55,
        181.15,
        181.76,
        182.35,
        182.96,
        183.55,
        184.15,
        184.75,
        185.33,
        185.95,
        186.56,
        187.15,
        187.76,
        188.35,
        188.95,
        189.55,
        190.16,
        190.74,
        191.36,
        191.93
      ],
      "tempoCandidateBpm": 100,
      "confirmationStatus": "CANDIDATE",
      "independentEstimator": {
        "bpm": 142.86,
        "score": 0.437111,
        "method": "low_frequency_energy_envelope_autocorrelation",
        "frameCount": 9602,
        "limitation": null
      },
      "downbeatGridAssumption": "four-beat grouping for diagnostics only",
      "downbeatCandidateTimesSeconds": [
        0.56,
        2.93,
        5.36,
        7.75,
        10.16,
        12.55,
        14.96,
        17.35,
        19.75,
        22.15,
        24.56,
        26.96,
        29.37,
        31.76,
        34.16,
        36.56,
        38.96,
        41.35,
        43.76,
        46.16,
        48.54,
        50.96,
        53.37,
        55.75,
        58.16,
        60.55,
        62.96,
        65.35,
        67.76,
        70.16,
        72.57,
        74.95,
        77.36,
        79.75,
        82.15,
        84.55,
        86.95,
        89.36,
        91.76,
        94.16,
        96.56,
        98.95,
        101.36,
        103.76,
        106.16,
        108.56,
        110.96,
        113.35,
        115.76,
        118.16,
        120.55,
        122.95,
        125.33,
        127.76,
        130.16,
        132.55,
        134.93,
        137.36,
        139.77,
        142.15,
        144.55,
        146.96,
        149.37,
        151.75,
        154.16,
        156.55,
        158.96,
        161.35,
        163.76,
        166.15,
        168.57,
        170.95,
        173.36,
        175.75,
        178.16,
        180.55,
        182.96,
        185.33,
        187.76,
        190.16
      ]
    },
    "durationSeconds": 192.048,
    "loudnessRangeLu": 5,
    "tempoConfidence": 0.2499,
    "harmonicFeatures": {
      "key": null,
      "mode": null,
      "method": "fft_harmonic_chroma_ensemble",
      "status": "measured",
      "confidence": 0.221287438776809,
      "limitation": "The tonal centre remains provisional. A stable window consensus was not reached across the analyzed audio segments.",
      "tuningCents": -0.7255542409706326,
      "segmentChroma": [
        {
          "chroma": [
            0.026321,
            0.012706,
            0.095608,
            0.103804,
            0.028169,
            0.175117,
            0.105106,
            0.041422,
            0.066362,
            0.069946,
            0.19817,
            0.077269
          ],
          "endSeconds": 12,
          "winningKey": "A#",
          "winningMode": "major",
          "startSeconds": 0,
          "winningScore": 0.616129
        },
        {
          "chroma": [
            0.024418,
            0.241446,
            0.009193,
            0.167495,
            0.018754,
            0.128666,
            0.024419,
            0.077026,
            0.067554,
            0.03332,
            0.183998,
            0.023711
          ],
          "endSeconds": 24,
          "winningKey": "A#",
          "winningMode": "minor",
          "startSeconds": 12,
          "winningScore": 0.755935
        },
        {
          "chroma": [
            0.073083,
            0.192314,
            0.034337,
            0.12811,
            0.080765,
            0.078189,
            0.08815,
            0.040248,
            0.059288,
            0.035529,
            0.136062,
            0.053926
          ],
          "endSeconds": 36,
          "winningKey": "A#",
          "winningMode": "minor",
          "startSeconds": 24,
          "winningScore": 0.72426
        },
        {
          "chroma": [
            0.060959,
            0.050502,
            0.049454,
            0.03403,
            0.072677,
            0.048596,
            0.34974,
            0.060127,
            0.080608,
            0.038773,
            0.135848,
            0.018686
          ],
          "endSeconds": 48,
          "winningKey": "F#",
          "winningMode": "major",
          "startSeconds": 36,
          "winningScore": 0.538063
        },
        {
          "chroma": [
            0.101464,
            0.078107,
            0.042367,
            0.087673,
            0.076988,
            0.053569,
            0.18656,
            0.077106,
            0.077922,
            0.058647,
            0.087541,
            0.072057
          ],
          "endSeconds": 60,
          "winningKey": "F#",
          "winningMode": "major",
          "startSeconds": 48,
          "winningScore": 0.560745
        },
        {
          "chroma": [
            0.076073,
            0.029659,
            0.075728,
            0.019586,
            0.113393,
            0.072422,
            0.276789,
            0.083258,
            0.050167,
            0.040695,
            0.101351,
            0.060879
          ],
          "endSeconds": 72,
          "winningKey": "F#",
          "winningMode": "minor",
          "startSeconds": 60,
          "winningScore": 0.366474
        },
        {
          "chroma": [
            0.038119,
            0.075076,
            0.035715,
            0.051133,
            0.044787,
            0.068763,
            0.326775,
            0.05714,
            0.092335,
            0.036858,
            0.100579,
            0.07272
          ],
          "endSeconds": 84,
          "winningKey": "F#",
          "winningMode": "major",
          "startSeconds": 72,
          "winningScore": 0.666148
        },
        {
          "chroma": [
            0.038714,
            0.046747,
            0.05818,
            0.187341,
            0.060483,
            0.133916,
            0.083925,
            0.079313,
            0.08451,
            0.045764,
            0.133092,
            0.048014
          ],
          "endSeconds": 96,
          "winningKey": "D#",
          "winningMode": "major",
          "startSeconds": 84,
          "winningScore": 0.700958
        },
        {
          "chroma": [
            0.085773,
            0.076489,
            0.033775,
            0.092274,
            0.066161,
            0.040635,
            0.235253,
            0.086332,
            0.077474,
            0.055587,
            0.103007,
            0.04724
          ],
          "endSeconds": 114,
          "winningKey": "F#",
          "winningMode": "major",
          "startSeconds": 102,
          "winningScore": 0.583491
        },
        {
          "chroma": [
            0.06745,
            0.052397,
            0.026733,
            0.039893,
            0.128241,
            0.024195,
            0.276389,
            0.043374,
            0.11678,
            0.040302,
            0.128008,
            0.05624
          ],
          "endSeconds": 126,
          "winningKey": "F#",
          "winningMode": "major",
          "startSeconds": 114,
          "winningScore": 0.524405
        },
        {
          "chroma": [
            0.071832,
            0.047694,
            0.041765,
            0.084563,
            0.048821,
            0.047887,
            0.201109,
            0.140335,
            0.084026,
            0.058932,
            0.093624,
            0.079413
          ],
          "endSeconds": 138,
          "winningKey": "F#",
          "winningMode": "major",
          "startSeconds": 126,
          "winningScore": 0.435372
        },
        {
          "chroma": [
            0.070537,
            0.057328,
            0.051311,
            0.044771,
            0.091435,
            0.04853,
            0.217271,
            0.054871,
            0.085839,
            0.045947,
            0.181021,
            0.051137
          ],
          "endSeconds": 150,
          "winningKey": "F#",
          "winningMode": "major",
          "startSeconds": 138,
          "winningScore": 0.557775
        },
        {
          "chroma": [
            0.088815,
            0.070959,
            0.027235,
            0.06842,
            0.055083,
            0.059376,
            0.218348,
            0.066899,
            0.042529,
            0.041774,
            0.218554,
            0.042007
          ],
          "endSeconds": 162,
          "winningKey": "F#",
          "winningMode": "major",
          "startSeconds": 150,
          "winningScore": 0.591394
        },
        {
          "chroma": [
            0.05884,
            0.076457,
            0.035666,
            0.053853,
            0.090704,
            0.066742,
            0.173812,
            0.066161,
            0.04321,
            0.058318,
            0.191147,
            0.08509
          ],
          "endSeconds": 174,
          "winningKey": "F#",
          "winningMode": "major",
          "startSeconds": 162,
          "winningScore": 0.5709
        },
        {
          "chroma": [
            0.086914,
            0.033008,
            0.0477,
            0.063197,
            0.070228,
            0.113609,
            0.200718,
            0.086214,
            0.080149,
            0.066898,
            0.108458,
            0.042907
          ],
          "endSeconds": 186,
          "winningKey": "F#",
          "winningMode": "major",
          "startSeconds": 174,
          "winningScore": 0.356427
        },
        {
          "chroma": [
            0.040471,
            0.066777,
            0.065073,
            0.078747,
            0.09161,
            0.175288,
            0.123786,
            0.066988,
            0.029411,
            0.069714,
            0.118343,
            0.073793
          ],
          "endSeconds": 192.048,
          "winningKey": "A#",
          "winningMode": "minor",
          "startSeconds": 180.048,
          "winningScore": 0.373234
        }
      ],
      "topCandidates": [
        {
          "key": "F#",
          "mode": "major",
          "score": 1.285111
        },
        {
          "key": "F#",
          "mode": "minor",
          "score": 1.096151
        },
        {
          "key": "A#",
          "mode": "minor",
          "score": 1.058342
        },
        {
          "key": "D#",
          "mode": "minor",
          "score": 0.981213
        },
        {
          "key": "B",
          "mode": "major",
          "score": 0.882374
        }
      ],
      "analysisWindows": 16,
      "tonalResolution": {
        "mode": "major",
        "tonic": "F#",
        "method": "circle_of_fifths_audio_first_v1",
        "status": "PROVISIONAL",
        "candidates": [
          {
            "mode": "major",
            "score": 1.285111,
            "tonic": "F#",
            "margin": 0,
            "pitchClass": 6,
            "bootstrapShare": 0.988281,
            "windowAgreement": 0.5
          },
          {
            "mode": "minor",
            "score": 1.096151,
            "tonic": "F#",
            "margin": 0.147038,
            "pitchClass": 6,
            "bootstrapShare": 0,
            "windowAgreement": 0.125
          },
          {
            "mode": "minor",
            "score": 1.058342,
            "tonic": "A#",
            "margin": 0.176459,
            "pitchClass": 10,
            "bootstrapShare": 0.011719,
            "windowAgreement": 0.25
          },
          {
            "mode": "minor",
            "score": 0.981213,
            "tonic": "D#",
            "margin": 0.236476,
            "pitchClass": 3,
            "bootstrapShare": 0,
            "windowAgreement": 0.0625
          },
          {
            "mode": "major",
            "score": 0.882374,
            "tonic": "B",
            "margin": 0.313387,
            "pitchClass": 11,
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
          "LOW_WINDOW_CONSENSUS"
        ],
        "meanSalience": 0.261287,
        "bootstrapShare": 0.988281,
        "runnerUpMargin": 0.147038,
        "windowAgreement": 0.5,
        "validWindowCount": 16,
        "downbeatAnchorWindowCount": 0,
        "cadenceWeightedWindowCount": 0
      },
      "windowConsensus": {
        "method": "deterministic_window_bootstrap",
        "winner": "F#:major",
        "iterations": 1000,
        "windowCount": 16,
        "observedAgreement": 0.625,
        "lowerAgreementBound": 0.375,
        "upperAgreementBound": 0.875
      },
      "resolutionStatus": "PROVISIONAL",
      "segmentAgreement": 0.5,
      "fftButterflyCount": 9437184,
      "confidenceSemantics": "heuristic_score_diagnostic_not_calibrated_probability",
      "independentEstimator": {
        "key": "A#",
        "mode": "minor",
        "score": 0.775417,
        "margin": 0.168178,
        "method": "goertzel_pitch_frequency_bank",
        "limitation": null,
        "analyzedPitchCount": 12
      },
      "tuningEvidenceWindows": 16,
      "relativeMajorMinorAmbiguity": false,
      "independentEstimatorDisagrees": false
    },
    "tempoCandidateBpm": 100,
    "keySegmentAgreement": 0.5,
    "vocalArrangementAnalysis": {
      "method": "autocorrelation_voiced_periodicity",
      "status": "signal_diagnostics_only",
      "labelBasis": "Section boundaries use windowed spectral-flux novelty, RMS level changes, chroma movement and vocal-band activity changes. Labels use track position and repeated-section similarity; all labels are provisional.",
      "provenance": "SIGNAL_DERIVED_NO_STEM_WORKER",
      "limitations": [
        "Vocal-band activity and 70–500 Hz F0 candidates are inferred from the mixed uploaded master; this is not proof of human vocals, and instruments can produce similar energy and periodicity.",
        "No source separation or human-voice classifier is used; singing versus rap, lead versus backing, singer count, lyrics and delivery quality are not determined.",
        "Arrangement labels and transition triggers are deterministic provisional hypotheses and require human listening confirmation."
      ],
      "sampledFrames": 512,
      "schemaVersion": "1.0.0",
      "voicePresence": "undetermined",
      "analysisReason": "Percentage counts windows exceeding provisional 250–3500 Hz band-salience and spectral-harmonicity thresholds; it is not a calibrated probability of human vocals.",
      "analysisStatus": "MEASURED_SIGNAL",
      "energyOverTimeMethod": "SHORT_TERM_RMS_3S_HOP_0_5S_NORMALIZED_RMS",
      "energyOverTime": [{"value":-26.98,"timeSeconds":1.5},{"value":-26.83,"timeSeconds":2},{"value":-26.73,"timeSeconds":2.5},{"value":-25.91,"timeSeconds":3},{"value":-25.08,"timeSeconds":3.5},{"value":-24.12,"timeSeconds":4},{"value":-24.66,"timeSeconds":4.5},{"value":-25.11,"timeSeconds":5},{"value":-24.83,"timeSeconds":5.5},{"value":-24.93,"timeSeconds":6},{"value":-24.83,"timeSeconds":6.5},{"value":-25.61,"timeSeconds":7},{"value":-25.28,"timeSeconds":7.5},{"value":-24.67,"timeSeconds":8},{"value":-24.81,"timeSeconds":8.5},{"value":-24.84,"timeSeconds":9},{"value":-25.92,"timeSeconds":9.5},{"value":-26.23,"timeSeconds":10},{"value":-26.27,"timeSeconds":10.5},{"value":-26.68,"timeSeconds":11},{"value":-26.11,"timeSeconds":11.5},{"value":-25.84,"timeSeconds":12},{"value":-25.17,"timeSeconds":12.5},{"value":-25.31,"timeSeconds":13},{"value":-24.98,"timeSeconds":13.5},{"value":-25.35,"timeSeconds":14},{"value":-26.36,"timeSeconds":14.5},{"value":-26.09,"timeSeconds":15},{"value":-27.3,"timeSeconds":15.5},{"value":-27.11,"timeSeconds":16},{"value":-27.58,"timeSeconds":16.5},{"value":-27.22,"timeSeconds":17},{"value":-26.05,"timeSeconds":17.5},{"value":-24.27,"timeSeconds":18},{"value":-23.07,"timeSeconds":18.5},{"value":-23.02,"timeSeconds":19},{"value":-22.29,"timeSeconds":19.5},{"value":-21.67,"timeSeconds":20},{"value":-21.71,"timeSeconds":20.5},{"value":-22.01,"timeSeconds":21},{"value":-22.64,"timeSeconds":21.5},{"value":-22.06,"timeSeconds":22},{"value":-21.95,"timeSeconds":22.5},{"value":-22.45,"timeSeconds":23},{"value":-22.19,"timeSeconds":23.5},{"value":-22.93,"timeSeconds":24},{"value":-22.71,"timeSeconds":24.5},{"value":-22.94,"timeSeconds":25},{"value":-23.05,"timeSeconds":25.5},{"value":-22.66,"timeSeconds":26},{"value":-22.97,"timeSeconds":26.5},{"value":-22.86,"timeSeconds":27},{"value":-22.32,"timeSeconds":27.5},{"value":-22,"timeSeconds":28},{"value":-22.5,"timeSeconds":28.5},{"value":-22.9,"timeSeconds":29},{"value":-22.63,"timeSeconds":29.5},{"value":-22.41,"timeSeconds":30},{"value":-22.93,"timeSeconds":30.5},{"value":-23.35,"timeSeconds":31},{"value":-22.93,"timeSeconds":31.5},{"value":-22.78,"timeSeconds":32},{"value":-22.62,"timeSeconds":32.5},{"value":-22.8,"timeSeconds":33},{"value":-22.9,"timeSeconds":33.5},{"value":-22.67,"timeSeconds":34},{"value":-22.68,"timeSeconds":34.5},{"value":-22.81,"timeSeconds":35},{"value":-22.78,"timeSeconds":35.5},{"value":-22.65,"timeSeconds":36},{"value":-22.66,"timeSeconds":36.5},{"value":-22.31,"timeSeconds":37},{"value":-20.56,"timeSeconds":37.5},{"value":-18.92,"timeSeconds":38},{"value":-17.81,"timeSeconds":38.5},{"value":-17.38,"timeSeconds":39},{"value":-17.42,"timeSeconds":39.5},{"value":-17.05,"timeSeconds":40},{"value":-17.03,"timeSeconds":40.5},{"value":-17,"timeSeconds":41},{"value":-17.92,"timeSeconds":41.5},{"value":-18.04,"timeSeconds":42},{"value":-17.16,"timeSeconds":42.5},{"value":-16.41,"timeSeconds":43},{"value":-16.12,"timeSeconds":43.5},{"value":-17.03,"timeSeconds":44},{"value":-17.33,"timeSeconds":44.5},{"value":-16.97,"timeSeconds":45},{"value":-16.78,"timeSeconds":45.5},{"value":-17.39,"timeSeconds":46},{"value":-18.34,"timeSeconds":46.5},{"value":-17.71,"timeSeconds":47},{"value":-16.73,"timeSeconds":47.5},{"value":-16.19,"timeSeconds":48},{"value":-16.73,"timeSeconds":48.5},{"value":-17.4,"timeSeconds":49},{"value":-16.97,"timeSeconds":49.5},{"value":-16.99,"timeSeconds":50},{"value":-17.04,"timeSeconds":50.5},{"value":-17.87,"timeSeconds":51},{"value":-17.97,"timeSeconds":51.5},{"value":-17.02,"timeSeconds":52},{"value":-16.52,"timeSeconds":52.5},{"value":-16.15,"timeSeconds":53},{"value":-16.82,"timeSeconds":53.5},{"value":-17.36,"timeSeconds":54},{"value":-17.24,"timeSeconds":54.5},{"value":-17.2,"timeSeconds":55},{"value":-17.15,"timeSeconds":55.5},{"value":-18.16,"timeSeconds":56},{"value":-18.19,"timeSeconds":56.5},{"value":-17.08,"timeSeconds":57},{"value":-16.27,"timeSeconds":57.5},{"value":-16.41,"timeSeconds":58},{"value":-17.28,"timeSeconds":58.5},{"value":-17.16,"timeSeconds":59},{"value":-16.74,"timeSeconds":59.5},{"value":-16.63,"timeSeconds":60},{"value":-17.5,"timeSeconds":60.5},{"value":-17.88,"timeSeconds":61},{"value":-17.07,"timeSeconds":61.5},{"value":-16.31,"timeSeconds":62},{"value":-16.04,"timeSeconds":62.5},{"value":-16.51,"timeSeconds":63},{"value":-17,"timeSeconds":63.5},{"value":-16.96,"timeSeconds":64},{"value":-17.03,"timeSeconds":64.5},{"value":-17.05,"timeSeconds":65},{"value":-17.67,"timeSeconds":65.5},{"value":-18.13,"timeSeconds":66},{"value":-17.2,"timeSeconds":66.5},{"value":-16.34,"timeSeconds":67},{"value":-16.08,"timeSeconds":67.5},{"value":-16.87,"timeSeconds":68},{"value":-17.3,"timeSeconds":68.5},{"value":-16.76,"timeSeconds":69},{"value":-16.71,"timeSeconds":69.5},{"value":-17.31,"timeSeconds":70},{"value":-17.97,"timeSeconds":70.5},{"value":-17.2,"timeSeconds":71},{"value":-16.45,"timeSeconds":71.5},{"value":-15.92,"timeSeconds":72},{"value":-16.31,"timeSeconds":72.5},{"value":-16.94,"timeSeconds":73},{"value":-16.75,"timeSeconds":73.5},{"value":-17.06,"timeSeconds":74},{"value":-16.98,"timeSeconds":74.5},{"value":-17.93,"timeSeconds":75},{"value":-18.31,"timeSeconds":75.5},{"value":-18.23,"timeSeconds":76},{"value":-18.71,"timeSeconds":76.5},{"value":-19.65,"timeSeconds":77},{"value":-21.72,"timeSeconds":77.5},{"value":-23.46,"timeSeconds":78},{"value":-23.9,"timeSeconds":78.5},{"value":-24.12,"timeSeconds":79},{"value":-23.59,"timeSeconds":79.5},{"value":-23.26,"timeSeconds":80},{"value":-23.08,"timeSeconds":80.5},{"value":-22.72,"timeSeconds":81},{"value":-23.17,"timeSeconds":81.5},{"value":-23.1,"timeSeconds":82},{"value":-23.7,"timeSeconds":82.5},{"value":-23.79,"timeSeconds":83},{"value":-23.13,"timeSeconds":83.5},{"value":-22.88,"timeSeconds":84},{"value":-22.55,"timeSeconds":84.5},{"value":-22.1,"timeSeconds":85},{"value":-21.49,"timeSeconds":85.5},{"value":-21.61,"timeSeconds":86},{"value":-22.16,"timeSeconds":86.5},{"value":-22.56,"timeSeconds":87},{"value":-23.18,"timeSeconds":87.5},{"value":-23.58,"timeSeconds":88},{"value":-24.56,"timeSeconds":88.5},{"value":-24.35,"timeSeconds":89},{"value":-23.89,"timeSeconds":89.5},{"value":-23.86,"timeSeconds":90},{"value":-23.62,"timeSeconds":90.5},{"value":-23.66,"timeSeconds":91},{"value":-23.4,"timeSeconds":91.5},{"value":-23.93,"timeSeconds":92},{"value":-24.59,"timeSeconds":92.5},{"value":-24.25,"timeSeconds":93},{"value":-24.35,"timeSeconds":93.5},{"value":-24.34,"timeSeconds":94},{"value":-23.96,"timeSeconds":94.5},{"value":-22.35,"timeSeconds":95},{"value":-19.7,"timeSeconds":95.5},{"value":-18.04,"timeSeconds":96},{"value":-17.5,"timeSeconds":96.5},{"value":-17.56,"timeSeconds":97},{"value":-17.09,"timeSeconds":97.5},{"value":-16.93,"timeSeconds":98},{"value":-17.02,"timeSeconds":98.5},{"value":-17.95,"timeSeconds":99},{"value":-18.16,"timeSeconds":99.5},{"value":-17.08,"timeSeconds":100},{"value":-16.53,"timeSeconds":100.5},{"value":-16.15,"timeSeconds":101},{"value":-16.77,"timeSeconds":101.5},{"value":-17.3,"timeSeconds":102},{"value":-17.16,"timeSeconds":102.5},{"value":-17.05,"timeSeconds":103},{"value":-17.09,"timeSeconds":103.5},{"value":-18.13,"timeSeconds":104},{"value":-18.13,"timeSeconds":104.5},{"value":-16.97,"timeSeconds":105},{"value":-16.22,"timeSeconds":105.5},{"value":-16.34,"timeSeconds":106},{"value":-17.27,"timeSeconds":106.5},{"value":-17.14,"timeSeconds":107},{"value":-16.8,"timeSeconds":107.5},{"value":-16.77,"timeSeconds":108},{"value":-17.55,"timeSeconds":108.5},{"value":-18.13,"timeSeconds":109},{"value":-17.22,"timeSeconds":109.5},{"value":-16.5,"timeSeconds":110},{"value":-16.25,"timeSeconds":110.5},{"value":-16.66,"timeSeconds":111},{"value":-17.21,"timeSeconds":111.5},{"value":-17.01,"timeSeconds":112},{"value":-17.03,"timeSeconds":112.5},{"value":-16.96,"timeSeconds":113},{"value":-17.92,"timeSeconds":113.5},{"value":-17.99,"timeSeconds":114},{"value":-17.05,"timeSeconds":114.5},{"value":-16.33,"timeSeconds":115},{"value":-16.06,"timeSeconds":115.5},{"value":-16.99,"timeSeconds":116},{"value":-17.19,"timeSeconds":116.5},{"value":-16.86,"timeSeconds":117},{"value":-16.75,"timeSeconds":117.5},{"value":-17.27,"timeSeconds":118},{"value":-18.15,"timeSeconds":118.5},{"value":-17.45,"timeSeconds":119},{"value":-16.54,"timeSeconds":119.5},{"value":-16.05,"timeSeconds":120},{"value":-16.54,"timeSeconds":120.5},{"value":-17,"timeSeconds":121},{"value":-16.7,"timeSeconds":121.5},{"value":-16.7,"timeSeconds":122},{"value":-16.72,"timeSeconds":122.5},{"value":-17.59,"timeSeconds":123},{"value":-17.78,"timeSeconds":123.5},{"value":-17.06,"timeSeconds":124},{"value":-16.5,"timeSeconds":124.5},{"value":-16.17,"timeSeconds":125},{"value":-16.81,"timeSeconds":125.5},{"value":-17.29,"timeSeconds":126},{"value":-17.12,"timeSeconds":126.5},{"value":-16.94,"timeSeconds":127},{"value":-17.07,"timeSeconds":127.5},{"value":-17.83,"timeSeconds":128},{"value":-17.7,"timeSeconds":128.5},{"value":-16.68,"timeSeconds":129},{"value":-15.95,"timeSeconds":129.5},{"value":-16.08,"timeSeconds":130},{"value":-16.89,"timeSeconds":130.5},{"value":-16.85,"timeSeconds":131},{"value":-16.66,"timeSeconds":131.5},{"value":-16.7,"timeSeconds":132},{"value":-17.53,"timeSeconds":132.5},{"value":-18.14,"timeSeconds":133},{"value":-17.34,"timeSeconds":133.5},{"value":-16.54,"timeSeconds":134},{"value":-16.25,"timeSeconds":134.5},{"value":-16.76,"timeSeconds":135},{"value":-17.23,"timeSeconds":135.5},{"value":-16.85,"timeSeconds":136},{"value":-16.85,"timeSeconds":136.5},{"value":-16.82,"timeSeconds":137},{"value":-17.73,"timeSeconds":137.5},{"value":-17.71,"timeSeconds":138},{"value":-16.86,"timeSeconds":138.5},{"value":-16.26,"timeSeconds":139},{"value":-16.01,"timeSeconds":139.5},{"value":-16.76,"timeSeconds":140},{"value":-16.95,"timeSeconds":140.5},{"value":-16.77,"timeSeconds":141},{"value":-16.62,"timeSeconds":141.5},{"value":-17.2,"timeSeconds":142},{"value":-18.11,"timeSeconds":142.5},{"value":-17.64,"timeSeconds":143},{"value":-16.82,"timeSeconds":143.5},{"value":-16.35,"timeSeconds":144},{"value":-16.8,"timeSeconds":144.5},{"value":-17.33,"timeSeconds":145},{"value":-16.92,"timeSeconds":145.5},{"value":-16.9,"timeSeconds":146},{"value":-16.82,"timeSeconds":146.5},{"value":-17.56,"timeSeconds":147},{"value":-17.58,"timeSeconds":147.5},{"value":-16.73,"timeSeconds":148},{"value":-16.4,"timeSeconds":148.5},{"value":-16.03,"timeSeconds":149},{"value":-16.71,"timeSeconds":149.5},{"value":-17.13,"timeSeconds":150},{"value":-17.14,"timeSeconds":150.5},{"value":-17.14,"timeSeconds":151},{"value":-17,"timeSeconds":151.5},{"value":-17.86,"timeSeconds":152},{"value":-17.59,"timeSeconds":152.5},{"value":-16.74,"timeSeconds":153},{"value":-15.95,"timeSeconds":153.5},{"value":-16.1,"timeSeconds":154},{"value":-16.92,"timeSeconds":154.5},{"value":-16.79,"timeSeconds":155},{"value":-16.59,"timeSeconds":155.5},{"value":-16.48,"timeSeconds":156},{"value":-17.29,"timeSeconds":156.5},{"value":-17.64,"timeSeconds":157},{"value":-16.83,"timeSeconds":157.5},{"value":-16.17,"timeSeconds":158},{"value":-15.92,"timeSeconds":158.5},{"value":-16.38,"timeSeconds":159},{"value":-16.81,"timeSeconds":159.5},{"value":-16.82,"timeSeconds":160},{"value":-16.99,"timeSeconds":160.5},{"value":-16.92,"timeSeconds":161},{"value":-17.55,"timeSeconds":161.5},{"value":-17.69,"timeSeconds":162},{"value":-16.89,"timeSeconds":162.5},{"value":-16.1,"timeSeconds":163},{"value":-15.81,"timeSeconds":163.5},{"value":-16.52,"timeSeconds":164},{"value":-16.85,"timeSeconds":164.5},{"value":-16.55,"timeSeconds":165},{"value":-16.55,"timeSeconds":165.5},{"value":-17.05,"timeSeconds":166},{"value":-17.62,"timeSeconds":166.5},{"value":-17,"timeSeconds":167},{"value":-16.25,"timeSeconds":167.5},{"value":-15.79,"timeSeconds":168},{"value":-16.15,"timeSeconds":168.5},{"value":-16.7,"timeSeconds":169},{"value":-16.6,"timeSeconds":169.5},{"value":-16.85,"timeSeconds":170},{"value":-16.93,"timeSeconds":170.5},{"value":-17.76,"timeSeconds":171},{"value":-18.51,"timeSeconds":171.5},{"value":-17.62,"timeSeconds":172},{"value":-16.95,"timeSeconds":172.5},{"value":-16.5,"timeSeconds":173},{"value":-17.24,"timeSeconds":173.5},{"value":-17.8,"timeSeconds":174},{"value":-17.23,"timeSeconds":174.5},{"value":-17.08,"timeSeconds":175},{"value":-17.11,"timeSeconds":175.5},{"value":-18.2,"timeSeconds":176},{"value":-18.02,"timeSeconds":176.5},{"value":-16.92,"timeSeconds":177},{"value":-16.17,"timeSeconds":177.5},{"value":-16.38,"timeSeconds":178},{"value":-17.31,"timeSeconds":178.5},{"value":-17.2,"timeSeconds":179},{"value":-16.97,"timeSeconds":179.5},{"value":-16.92,"timeSeconds":180},{"value":-17.9,"timeSeconds":180.5},{"value":-18.8,"timeSeconds":181},{"value":-17.97,"timeSeconds":181.5},{"value":-16.98,"timeSeconds":182},{"value":-16.67,"timeSeconds":182.5},{"value":-17.24,"timeSeconds":183},{"value":-17.74,"timeSeconds":183.5},{"value":-17.24,"timeSeconds":184},{"value":-16.98,"timeSeconds":184.5},{"value":-17.04,"timeSeconds":185},{"value":-17.83,"timeSeconds":185.5},{"value":-17.78,"timeSeconds":186},{"value":-16.87,"timeSeconds":186.5},{"value":-16.13,"timeSeconds":187},{"value":-15.92,"timeSeconds":187.5},{"value":-16.78,"timeSeconds":188},{"value":-17.14,"timeSeconds":188.5},{"value":-16.92,"timeSeconds":189},{"value":-16.9,"timeSeconds":189.5},{"value":-17.48,"timeSeconds":190},{"value":-18.56,"timeSeconds":190.5}],
      "periodicFrames": 205,
      "vocalF0RangeHz": {
        "p10": 95.5,
        "p90": 276.3
      },
      "vocalMedianF0Hz": 174.7,
      "inferredSections": [
        {
          "index": 1,
          "label": "Intro",
          "endSeconds": 2.474666666666667,
          "provisional": true,
          "startSeconds": 0
        },
        {
          "index": 2,
          "label": "Verse 1",
          "endSeconds": 9.045333333333334,
          "provisional": true,
          "startSeconds": 2.474666666666667
        },
        {
          "index": 3,
          "label": "Chorus",
          "endSeconds": 19.882666666666665,
          "provisional": true,
          "startSeconds": 9.045333333333334
        },
        {
          "index": 4,
          "label": "Final chorus",
          "endSeconds": 25.344,
          "provisional": true,
          "startSeconds": 19.882666666666665
        },
        {
          "index": 5,
          "label": "Final chorus",
          "endSeconds": 31.232,
          "provisional": true,
          "startSeconds": 25.344
        },
        {
          "index": 6,
          "label": "Final chorus",
          "endSeconds": 40.27733333333333,
          "provisional": true,
          "startSeconds": 31.232
        },
        {
          "index": 7,
          "label": "Bridge",
          "endSeconds": 50.26133333333333,
          "provisional": true,
          "startSeconds": 40.27733333333333
        },
        {
          "index": 8,
          "label": "Bridge",
          "endSeconds": 55.97866666666667,
          "provisional": true,
          "startSeconds": 50.26133333333333
        },
        {
          "index": 9,
          "label": "Final chorus",
          "endSeconds": 65.536,
          "provisional": true,
          "startSeconds": 55.97866666666667
        },
        {
          "index": 10,
          "label": "Final chorus",
          "endSeconds": 78.67733333333334,
          "provisional": true,
          "startSeconds": 65.536
        },
        {
          "index": 11,
          "label": "Final chorus",
          "endSeconds": 86.272,
          "provisional": true,
          "startSeconds": 78.67733333333334
        },
        {
          "index": 12,
          "label": "Final chorus",
          "endSeconds": 94.03733333333334,
          "provisional": true,
          "startSeconds": 86.272
        },
        {
          "index": 13,
          "label": "Bridge",
          "endSeconds": 99.15733333333333,
          "provisional": true,
          "startSeconds": 94.03733333333334
        },
        {
          "index": 14,
          "label": "Bridge",
          "endSeconds": 113.57866666666666,
          "provisional": true,
          "startSeconds": 99.15733333333333
        },
        {
          "index": 15,
          "label": "Bridge",
          "endSeconds": 122.70933333333333,
          "provisional": true,
          "startSeconds": 113.57866666666666
        },
        {
          "index": 16,
          "label": "Bridge",
          "endSeconds": 127.82933333333334,
          "provisional": true,
          "startSeconds": 122.70933333333333
        },
        {
          "index": 17,
          "label": "Bridge",
          "endSeconds": 137.55733333333333,
          "provisional": true,
          "startSeconds": 127.82933333333334
        },
        {
          "index": 18,
          "label": "Bridge",
          "endSeconds": 146.26133333333334,
          "provisional": true,
          "startSeconds": 137.55733333333333
        },
        {
          "index": 19,
          "label": "Bridge",
          "endSeconds": 151.97866666666667,
          "provisional": true,
          "startSeconds": 146.26133333333334
        },
        {
          "index": 20,
          "label": "Final chorus",
          "endSeconds": 161.536,
          "provisional": true,
          "startSeconds": 151.97866666666667
        },
        {
          "index": 21,
          "label": "Final chorus",
          "endSeconds": 171.008,
          "provisional": true,
          "startSeconds": 161.536
        },
        {
          "index": 22,
          "label": "Final chorus",
          "endSeconds": 184.23466666666667,
          "provisional": true,
          "startSeconds": 171.008
        },
        {
          "index": 23,
          "label": "Final chorus",
          "endSeconds": 189.952,
          "provisional": true,
          "startSeconds": 184.23466666666667
        },
        {
          "index": 24,
          "label": "Outro",
          "endSeconds": 192.048,
          "provisional": true,
          "startSeconds": 189.952
        }
      ],
      "vocalPresencePct": 41.4,
      "activeWindowCount": 931,
      "lowerFundamentalHz": 87.84886217260626,
      "upperFundamentalHz": 287.2376630743051,
      "analysisWindowCount": 2249,
      "detectedTransitions": [
        {
          "id": "T1",
          "reason": "Energy drop",
          "toLabel": "Verse 1",
          "fromLabel": "Intro",
          "timestampSeconds": 2.474666666666667
        },
        {
          "id": "T2",
          "reason": "Energy rise",
          "toLabel": "Chorus",
          "fromLabel": "Verse 1",
          "timestampSeconds": 9.045333333333334
        },
        {
          "id": "T3",
          "reason": "Energy drop",
          "toLabel": "Final chorus",
          "fromLabel": "Chorus",
          "timestampSeconds": 19.882666666666665
        },
        {
          "id": "T4",
          "reason": "Energy rise",
          "toLabel": "Final chorus",
          "fromLabel": "Final chorus",
          "timestampSeconds": 25.344
        },
        {
          "id": "T5",
          "reason": "Energy drop",
          "toLabel": "Final chorus",
          "fromLabel": "Final chorus",
          "timestampSeconds": 31.232
        },
        {
          "id": "T6",
          "reason": "Energy drop",
          "toLabel": "Bridge",
          "fromLabel": "Final chorus",
          "timestampSeconds": 40.27733333333333
        },
        {
          "id": "T7",
          "reason": "Energy rise",
          "toLabel": "Bridge",
          "fromLabel": "Bridge",
          "timestampSeconds": 50.26133333333333
        },
        {
          "id": "T8",
          "reason": "Energy rise",
          "toLabel": "Final chorus",
          "fromLabel": "Bridge",
          "timestampSeconds": 55.97866666666667
        },
        {
          "id": "T9",
          "reason": "Energy rise",
          "toLabel": "Final chorus",
          "fromLabel": "Final chorus",
          "timestampSeconds": 65.536
        },
        {
          "id": "T10",
          "reason": "Energy drop",
          "toLabel": "Final chorus",
          "fromLabel": "Final chorus",
          "timestampSeconds": 78.67733333333334
        },
        {
          "id": "T11",
          "reason": "Energy rise",
          "toLabel": "Final chorus",
          "fromLabel": "Final chorus",
          "timestampSeconds": 86.272
        },
        {
          "id": "T12",
          "reason": "Energy rise",
          "toLabel": "Bridge",
          "fromLabel": "Final chorus",
          "timestampSeconds": 94.03733333333334
        },
        {
          "id": "T13",
          "reason": "Energy rise",
          "toLabel": "Bridge",
          "fromLabel": "Bridge",
          "timestampSeconds": 99.15733333333333
        },
        {
          "id": "T14",
          "reason": "Energy rise",
          "toLabel": "Bridge",
          "fromLabel": "Bridge",
          "timestampSeconds": 113.57866666666666
        },
        {
          "id": "T15",
          "reason": "Energy rise",
          "toLabel": "Bridge",
          "fromLabel": "Bridge",
          "timestampSeconds": 122.70933333333333
        },
        {
          "id": "T16",
          "reason": "Energy drop",
          "toLabel": "Bridge",
          "fromLabel": "Bridge",
          "timestampSeconds": 127.82933333333334
        },
        {
          "id": "T17",
          "reason": "Energy rise",
          "toLabel": "Bridge",
          "fromLabel": "Bridge",
          "timestampSeconds": 137.55733333333333
        },
        {
          "id": "T18",
          "reason": "Energy rise",
          "toLabel": "Bridge",
          "fromLabel": "Bridge",
          "timestampSeconds": 146.26133333333334
        },
        {
          "id": "T19",
          "reason": "Energy rise",
          "toLabel": "Final chorus",
          "fromLabel": "Bridge",
          "timestampSeconds": 151.97866666666667
        },
        {
          "id": "T20",
          "reason": "Energy rise",
          "toLabel": "Final chorus",
          "fromLabel": "Final chorus",
          "timestampSeconds": 161.536
        },
        {
          "id": "T21",
          "reason": "Energy drop",
          "toLabel": "Final chorus",
          "fromLabel": "Final chorus",
          "timestampSeconds": 171.008
        },
        {
          "id": "T22",
          "reason": "Energy drop",
          "toLabel": "Final chorus",
          "fromLabel": "Final chorus",
          "timestampSeconds": 184.23466666666667
        },
        {
          "id": "T23",
          "reason": "Energy rise",
          "toLabel": "Outro",
          "fromLabel": "Final chorus",
          "timestampSeconds": 189.952
        }
      ],
      "medianFundamentalHz": 179.1044776119403,
      "vocalActivityStatus": "SIGNAL_ACTIVITY_DETECTED",
      "vocalBandEnergyDbfs": -20.1,
      "vocalActivityIntervals": [
        {
          "endSeconds": 2.986666666666667,
          "startSeconds": 0
        },
        {
          "endSeconds": 3.584,
          "startSeconds": 3.2426666666666666
        },
        {
          "endSeconds": 4.010666666666666,
          "startSeconds": 3.6693333333333333
        },
        {
          "endSeconds": 4.352,
          "startSeconds": 4.096
        },
        {
          "endSeconds": 5.290666666666667,
          "startSeconds": 4.693333333333333
        },
        {
          "endSeconds": 6.741333333333333,
          "startSeconds": 5.717333333333333
        },
        {
          "endSeconds": 7.168,
          "startSeconds": 6.912
        },
        {
          "endSeconds": 7.765333333333333,
          "startSeconds": 7.594666666666667
        },
        {
          "endSeconds": 8.533333333333333,
          "startSeconds": 8.021333333333333
        },
        {
          "endSeconds": 8.96,
          "startSeconds": 8.789333333333333
        },
        {
          "endSeconds": 15.104,
          "startSeconds": 9.216
        },
        {
          "endSeconds": 16.72533333333333,
          "startSeconds": 15.274666666666667
        },
        {
          "endSeconds": 17.322666666666667,
          "startSeconds": 16.810666666666666
        },
        {
          "endSeconds": 19.11466666666667,
          "startSeconds": 17.493333333333332
        },
        {
          "endSeconds": 20.309333333333335,
          "startSeconds": 19.2
        },
        {
          "endSeconds": 20.82133333333333,
          "startSeconds": 20.394666666666666
        },
        {
          "endSeconds": 21.589333333333332,
          "startSeconds": 20.906666666666666
        },
        {
          "endSeconds": 21.845333333333333,
          "startSeconds": 21.674666666666667
        },
        {
          "endSeconds": 22.357333333333333,
          "startSeconds": 22.186666666666667
        },
        {
          "endSeconds": 23.21066666666667,
          "startSeconds": 22.442666666666668
        },
        {
          "endSeconds": 23.637333333333334,
          "startSeconds": 23.296
        },
        {
          "endSeconds": 25.856,
          "startSeconds": 23.722666666666665
        },
        {
          "endSeconds": 27.904,
          "startSeconds": 26.112
        },
        {
          "endSeconds": 28.330666666666666,
          "startSeconds": 28.16
        },
        {
          "endSeconds": 28.75733333333333,
          "startSeconds": 28.501333333333335
        },
        {
          "endSeconds": 29.098666666666666,
          "startSeconds": 28.842666666666666
        },
        {
          "endSeconds": 29.952,
          "startSeconds": 29.184
        },
        {
          "endSeconds": 30.208,
          "startSeconds": 30.037333333333333
        },
        {
          "endSeconds": 30.72,
          "startSeconds": 30.464
        },
        {
          "endSeconds": 31.573333333333334,
          "startSeconds": 30.890666666666668
        },
        {
          "endSeconds": 32.68266666666667,
          "startSeconds": 31.744
        },
        {
          "endSeconds": 33.19466666666667,
          "startSeconds": 33.024
        },
        {
          "endSeconds": 33.536,
          "startSeconds": 33.28
        },
        {
          "endSeconds": 34.048,
          "startSeconds": 33.62133333333333
        },
        {
          "endSeconds": 34.304,
          "startSeconds": 34.13333333333333
        },
        {
          "endSeconds": 35.157333333333334,
          "startSeconds": 34.56
        },
        {
          "endSeconds": 35.84,
          "startSeconds": 35.328
        },
        {
          "endSeconds": 36.437333333333335,
          "startSeconds": 36.181333333333335
        },
        {
          "endSeconds": 37.376,
          "startSeconds": 36.608
        },
        {
          "endSeconds": 38.31466666666667,
          "startSeconds": 37.461333333333336
        },
        {
          "endSeconds": 38.82666666666667,
          "startSeconds": 38.4
        },
        {
          "endSeconds": 39.25333333333333,
          "startSeconds": 38.912
        },
        {
          "endSeconds": 40.27733333333333,
          "startSeconds": 40.10666666666667
        },
        {
          "endSeconds": 41.04533333333333,
          "startSeconds": 40.87466666666667
        },
        {
          "endSeconds": 41.64266666666666,
          "startSeconds": 41.38666666666666
        },
        {
          "endSeconds": 41.984,
          "startSeconds": 41.81333333333333
        },
        {
          "endSeconds": 43.178666666666665,
          "startSeconds": 42.496
        },
        {
          "endSeconds": 43.605333333333334,
          "startSeconds": 43.264
        },
        {
          "endSeconds": 44.373333333333335,
          "startSeconds": 44.117333333333335
        },
        {
          "endSeconds": 45.056,
          "startSeconds": 44.885333333333335
        },
        {
          "endSeconds": 45.73866666666667,
          "startSeconds": 45.397333333333336
        },
        {
          "endSeconds": 46.336,
          "startSeconds": 46.165333333333336
        },
        {
          "endSeconds": 46.76266666666667,
          "startSeconds": 46.592
        },
        {
          "endSeconds": 47.616,
          "startSeconds": 47.36
        },
        {
          "endSeconds": 47.872,
          "startSeconds": 47.70133333333333
        },
        {
          "endSeconds": 48.46933333333333,
          "startSeconds": 47.95733333333333
        },
        {
          "endSeconds": 49.23733333333333,
          "startSeconds": 48.72533333333333
        },
        {
          "endSeconds": 49.92,
          "startSeconds": 49.74933333333333
        },
        {
          "endSeconds": 50.26133333333333,
          "startSeconds": 50.090666666666664
        },
        {
          "endSeconds": 50.602666666666664,
          "startSeconds": 50.346666666666664
        },
        {
          "endSeconds": 51.541333333333334,
          "startSeconds": 51.370666666666665
        },
        {
          "endSeconds": 53.16266666666667,
          "startSeconds": 52.138666666666666
        },
        {
          "endSeconds": 53.67466666666667,
          "startSeconds": 53.333333333333336
        },
        {
          "endSeconds": 54.69866666666667,
          "startSeconds": 54.528
        },
        {
          "endSeconds": 55.12533333333333,
          "startSeconds": 54.86933333333333
        },
        {
          "endSeconds": 55.63733333333333,
          "startSeconds": 55.46666666666667
        },
        {
          "endSeconds": 56.40533333333333,
          "startSeconds": 56.14933333333333
        },
        {
          "endSeconds": 56.832,
          "startSeconds": 56.66133333333333
        },
        {
          "endSeconds": 57.51466666666666,
          "startSeconds": 56.91733333333333
        },
        {
          "endSeconds": 58.19733333333333,
          "startSeconds": 57.6
        },
        {
          "endSeconds": 58.965333333333334,
          "startSeconds": 58.794666666666664
        },
        {
          "endSeconds": 59.221333333333334,
          "startSeconds": 59.050666666666665
        },
        {
          "endSeconds": 59.904,
          "startSeconds": 59.648
        },
        {
          "endSeconds": 60.416,
          "startSeconds": 59.989333333333335
        },
        {
          "endSeconds": 61.61066666666667,
          "startSeconds": 61.013333333333335
        },
        {
          "endSeconds": 61.952,
          "startSeconds": 61.781333333333336
        },
        {
          "endSeconds": 62.976,
          "startSeconds": 62.037333333333336
        },
        {
          "endSeconds": 64.256,
          "startSeconds": 64.08533333333334
        },
        {
          "endSeconds": 64.768,
          "startSeconds": 64.512
        },
        {
          "endSeconds": 65.19466666666666,
          "startSeconds": 64.85333333333334
        },
        {
          "endSeconds": 65.96266666666666,
          "startSeconds": 65.792
        },
        {
          "endSeconds": 66.38933333333334,
          "startSeconds": 66.13333333333334
        },
        {
          "endSeconds": 67.072,
          "startSeconds": 66.56
        },
        {
          "endSeconds": 67.75466666666667,
          "startSeconds": 67.15733333333333
        },
        {
          "endSeconds": 68.608,
          "startSeconds": 68.18133333333333
        },
        {
          "endSeconds": 69.97333333333333,
          "startSeconds": 69.29066666666667
        },
        {
          "endSeconds": 70.48533333333333,
          "startSeconds": 70.31466666666667
        },
        {
          "endSeconds": 70.74133333333333,
          "startSeconds": 70.57066666666667
        },
        {
          "endSeconds": 71.25333333333333,
          "startSeconds": 71.08266666666667
        },
        {
          "endSeconds": 71.50933333333333,
          "startSeconds": 71.33866666666667
        },
        {
          "endSeconds": 71.936,
          "startSeconds": 71.59466666666667
        },
        {
          "endSeconds": 72.61866666666667,
          "startSeconds": 72.02133333333333
        },
        {
          "endSeconds": 72.87466666666667,
          "startSeconds": 72.704
        },
        {
          "endSeconds": 73.472,
          "startSeconds": 73.216
        },
        {
          "endSeconds": 73.89866666666667,
          "startSeconds": 73.728
        },
        {
          "endSeconds": 74.32533333333333,
          "startSeconds": 74.06933333333333
        },
        {
          "endSeconds": 74.66666666666667,
          "startSeconds": 74.41066666666667
        },
        {
          "endSeconds": 75.264,
          "startSeconds": 75.09333333333333
        },
        {
          "endSeconds": 75.52,
          "startSeconds": 75.34933333333333
        },
        {
          "endSeconds": 76.032,
          "startSeconds": 75.86133333333333
        },
        {
          "endSeconds": 76.288,
          "startSeconds": 76.11733333333333
        },
        {
          "endSeconds": 76.71466666666667,
          "startSeconds": 76.45866666666667
        },
        {
          "endSeconds": 77.22666666666667,
          "startSeconds": 76.8
        },
        {
          "endSeconds": 77.824,
          "startSeconds": 77.312
        },
        {
          "endSeconds": 78.67733333333334,
          "startSeconds": 77.99466666666666
        },
        {
          "endSeconds": 79.95733333333334,
          "startSeconds": 79.18933333333334
        },
        {
          "endSeconds": 81.49333333333334,
          "startSeconds": 80.04266666666666
        },
        {
          "endSeconds": 82.688,
          "startSeconds": 81.57866666666666
        },
        {
          "endSeconds": 83.54133333333333,
          "startSeconds": 82.77333333333333
        },
        {
          "endSeconds": 83.88266666666667,
          "startSeconds": 83.62666666666667
        },
        {
          "endSeconds": 84.992,
          "startSeconds": 83.968
        },
        {
          "endSeconds": 85.93066666666667,
          "startSeconds": 85.16266666666667
        },
        {
          "endSeconds": 86.272,
          "startSeconds": 86.10133333333333
        },
        {
          "endSeconds": 87.12533333333333,
          "startSeconds": 86.35733333333333
        },
        {
          "endSeconds": 87.97866666666667,
          "startSeconds": 87.552
        },
        {
          "endSeconds": 88.32,
          "startSeconds": 88.064
        },
        {
          "endSeconds": 89.25866666666667,
          "startSeconds": 88.74666666666667
        },
        {
          "endSeconds": 89.94133333333333,
          "startSeconds": 89.42933333333333
        },
        {
          "endSeconds": 90.19733333333333,
          "startSeconds": 90.02666666666667
        },
        {
          "endSeconds": 91.648,
          "startSeconds": 90.28266666666667
        },
        {
          "endSeconds": 93.09866666666667,
          "startSeconds": 91.73333333333333
        },
        {
          "endSeconds": 93.952,
          "startSeconds": 93.52533333333334
        },
        {
          "endSeconds": 95.57333333333334,
          "startSeconds": 94.208
        },
        {
          "endSeconds": 95.91466666666666,
          "startSeconds": 95.65866666666666
        },
        {
          "endSeconds": 96.85333333333334,
          "startSeconds": 96.68266666666666
        },
        {
          "endSeconds": 97.62133333333334,
          "startSeconds": 97.45066666666666
        },
        {
          "endSeconds": 97.87733333333334,
          "startSeconds": 97.70666666666666
        },
        {
          "endSeconds": 98.304,
          "startSeconds": 98.048
        },
        {
          "endSeconds": 98.816,
          "startSeconds": 98.38933333333334
        },
        {
          "endSeconds": 99.15733333333333,
          "startSeconds": 98.90133333333333
        },
        {
          "endSeconds": 100.01066666666667,
          "startSeconds": 99.84
        },
        {
          "endSeconds": 100.26666666666667,
          "startSeconds": 100.096
        },
        {
          "endSeconds": 100.69333333333333,
          "startSeconds": 100.52266666666667
        },
        {
          "endSeconds": 101.20533333333333,
          "startSeconds": 100.94933333333333
        },
        {
          "endSeconds": 102.4,
          "startSeconds": 102.22933333333333
        },
        {
          "endSeconds": 102.656,
          "startSeconds": 102.48533333333333
        },
        {
          "endSeconds": 103.59466666666667,
          "startSeconds": 102.912
        },
        {
          "endSeconds": 103.936,
          "startSeconds": 103.76533333333333
        },
        {
          "endSeconds": 104.36266666666667,
          "startSeconds": 104.192
        },
        {
          "endSeconds": 104.78933333333333,
          "startSeconds": 104.61866666666667
        },
        {
          "endSeconds": 105.13066666666667,
          "startSeconds": 104.96
        },
        {
          "endSeconds": 106.06933333333333,
          "startSeconds": 105.30133333333333
        },
        {
          "endSeconds": 107.52,
          "startSeconds": 107.34933333333333
        },
        {
          "endSeconds": 108.37333333333333,
          "startSeconds": 107.69066666666667
        },
        {
          "endSeconds": 108.71466666666667,
          "startSeconds": 108.544
        },
        {
          "endSeconds": 109.14133333333334,
          "startSeconds": 108.97066666666667
        },
        {
          "endSeconds": 109.90933333333334,
          "startSeconds": 109.73866666666666
        },
        {
          "endSeconds": 110.592,
          "startSeconds": 110.42133333333334
        },
        {
          "endSeconds": 112.29866666666666,
          "startSeconds": 112.128
        },
        {
          "endSeconds": 112.72533333333334,
          "startSeconds": 112.46933333333334
        },
        {
          "endSeconds": 113.06666666666666,
          "startSeconds": 112.81066666666666
        },
        {
          "endSeconds": 114.432,
          "startSeconds": 114.26133333333334
        },
        {
          "endSeconds": 115.62666666666667,
          "startSeconds": 114.85866666666666
        },
        {
          "endSeconds": 116.05333333333333,
          "startSeconds": 115.712
        },
        {
          "endSeconds": 116.82133333333333,
          "startSeconds": 116.65066666666667
        },
        {
          "endSeconds": 117.76,
          "startSeconds": 116.90666666666667
        },
        {
          "endSeconds": 118.272,
          "startSeconds": 118.10133333333333
        },
        {
          "endSeconds": 118.784,
          "startSeconds": 118.61333333333333
        },
        {
          "endSeconds": 119.552,
          "startSeconds": 119.296
        },
        {
          "endSeconds": 119.808,
          "startSeconds": 119.63733333333333
        },
        {
          "endSeconds": 120.40533333333333,
          "startSeconds": 119.97866666666667
        },
        {
          "endSeconds": 121.088,
          "startSeconds": 120.91733333333333
        },
        {
          "endSeconds": 121.856,
          "startSeconds": 121.68533333333333
        },
        {
          "endSeconds": 122.624,
          "startSeconds": 122.112
        },
        {
          "endSeconds": 123.136,
          "startSeconds": 122.96533333333333
        },
        {
          "endSeconds": 123.56266666666667,
          "startSeconds": 123.392
        },
        {
          "endSeconds": 123.98933333333333,
          "startSeconds": 123.648
        },
        {
          "endSeconds": 124.33066666666667,
          "startSeconds": 124.16
        },
        {
          "endSeconds": 124.672,
          "startSeconds": 124.50133333333333
        },
        {
          "endSeconds": 125.09866666666667,
          "startSeconds": 124.75733333333334
        },
        {
          "endSeconds": 125.952,
          "startSeconds": 125.61066666666666
        },
        {
          "endSeconds": 126.72,
          "startSeconds": 126.54933333333334
        },
        {
          "endSeconds": 127.40266666666666,
          "startSeconds": 126.89066666666666
        },
        {
          "endSeconds": 128.34133333333332,
          "startSeconds": 128.17066666666668
        },
        {
          "endSeconds": 129.536,
          "startSeconds": 128.93866666666668
        },
        {
          "endSeconds": 130.13333333333333,
          "startSeconds": 129.62133333333333
        },
        {
          "endSeconds": 131.24266666666668,
          "startSeconds": 131.072
        },
        {
          "endSeconds": 131.49866666666668,
          "startSeconds": 131.328
        },
        {
          "endSeconds": 131.92533333333333,
          "startSeconds": 131.66933333333333
        },
        {
          "endSeconds": 132.26666666666668,
          "startSeconds": 132.01066666666668
        },
        {
          "endSeconds": 132.864,
          "startSeconds": 132.69333333333333
        },
        {
          "endSeconds": 133.632,
          "startSeconds": 133.46133333333333
        },
        {
          "endSeconds": 133.888,
          "startSeconds": 133.71733333333333
        },
        {
          "endSeconds": 134.31466666666665,
          "startSeconds": 134.05866666666665
        },
        {
          "endSeconds": 134.74133333333333,
          "startSeconds": 134.4
        },
        {
          "endSeconds": 135.25333333333333,
          "startSeconds": 134.912
        },
        {
          "endSeconds": 136.02133333333333,
          "startSeconds": 135.85066666666665
        },
        {
          "endSeconds": 136.448,
          "startSeconds": 136.10666666666665
        },
        {
          "endSeconds": 137.984,
          "startSeconds": 137.728
        },
        {
          "endSeconds": 138.752,
          "startSeconds": 138.496
        },
        {
          "endSeconds": 139.60533333333333,
          "startSeconds": 138.83733333333333
        },
        {
          "endSeconds": 139.86133333333333,
          "startSeconds": 139.69066666666666
        },
        {
          "endSeconds": 140.37333333333333,
          "startSeconds": 140.032
        },
        {
          "endSeconds": 141.824,
          "startSeconds": 141.39733333333334
        },
        {
          "endSeconds": 142.336,
          "startSeconds": 142.16533333333334
        },
        {
          "endSeconds": 142.76266666666666,
          "startSeconds": 142.592
        },
        {
          "endSeconds": 143.18933333333334,
          "startSeconds": 143.01866666666666
        },
        {
          "endSeconds": 143.53066666666666,
          "startSeconds": 143.36
        },
        {
          "endSeconds": 144.384,
          "startSeconds": 143.95733333333334
        },
        {
          "endSeconds": 145.152,
          "startSeconds": 144.55466666666666
        },
        {
          "endSeconds": 145.92,
          "startSeconds": 145.74933333333334
        },
        {
          "endSeconds": 146.60266666666666,
          "startSeconds": 146.34666666666666
        },
        {
          "endSeconds": 147.54133333333334,
          "startSeconds": 147.37066666666666
        },
        {
          "endSeconds": 149.16266666666667,
          "startSeconds": 148.13866666666667
        },
        {
          "endSeconds": 149.67466666666667,
          "startSeconds": 149.33333333333334
        },
        {
          "endSeconds": 150.69866666666667,
          "startSeconds": 150.528
        },
        {
          "endSeconds": 151.12533333333334,
          "startSeconds": 150.86933333333334
        },
        {
          "endSeconds": 152.32,
          "startSeconds": 152.14933333333335
        },
        {
          "endSeconds": 152.832,
          "startSeconds": 152.66133333333335
        },
        {
          "endSeconds": 153.088,
          "startSeconds": 152.91733333333335
        },
        {
          "endSeconds": 153.51466666666667,
          "startSeconds": 153.25866666666667
        },
        {
          "endSeconds": 154.19733333333335,
          "startSeconds": 153.6
        },
        {
          "endSeconds": 154.45333333333335,
          "startSeconds": 154.28266666666667
        },
        {
          "endSeconds": 155.22133333333332,
          "startSeconds": 154.79466666666667
        },
        {
          "endSeconds": 155.904,
          "startSeconds": 155.73333333333332
        },
        {
          "endSeconds": 156.416,
          "startSeconds": 155.98933333333332
        },
        {
          "endSeconds": 156.84266666666667,
          "startSeconds": 156.58666666666667
        },
        {
          "endSeconds": 157.61066666666667,
          "startSeconds": 157.01333333333332
        },
        {
          "endSeconds": 158.37866666666667,
          "startSeconds": 157.78133333333332
        },
        {
          "endSeconds": 158.976,
          "startSeconds": 158.464
        },
        {
          "endSeconds": 159.744,
          "startSeconds": 159.31733333333332
        },
        {
          "endSeconds": 160.256,
          "startSeconds": 160.08533333333332
        },
        {
          "endSeconds": 161.19466666666668,
          "startSeconds": 160.512
        },
        {
          "endSeconds": 161.96266666666668,
          "startSeconds": 161.792
        },
        {
          "endSeconds": 162.38933333333333,
          "startSeconds": 162.048
        },
        {
          "endSeconds": 163.072,
          "startSeconds": 162.56
        },
        {
          "endSeconds": 163.75466666666668,
          "startSeconds": 163.15733333333333
        },
        {
          "endSeconds": 164.608,
          "startSeconds": 164.18133333333333
        },
        {
          "endSeconds": 165.97333333333333,
          "startSeconds": 165.29066666666668
        },
        {
          "endSeconds": 166.48533333333333,
          "startSeconds": 166.31466666666665
        },
        {
          "endSeconds": 167.50933333333333,
          "startSeconds": 166.57066666666665
        },
        {
          "endSeconds": 167.936,
          "startSeconds": 167.59466666666665
        },
        {
          "endSeconds": 168.192,
          "startSeconds": 168.02133333333333
        },
        {
          "endSeconds": 168.61866666666666,
          "startSeconds": 168.27733333333333
        },
        {
          "endSeconds": 169.13066666666666,
          "startSeconds": 168.704
        },
        {
          "endSeconds": 169.472,
          "startSeconds": 169.216
        },
        {
          "endSeconds": 169.89866666666666,
          "startSeconds": 169.728
        },
        {
          "endSeconds": 170.32533333333333,
          "startSeconds": 170.06933333333333
        },
        {
          "endSeconds": 170.83733333333333,
          "startSeconds": 170.41066666666666
        },
        {
          "endSeconds": 171.264,
          "startSeconds": 171.09333333333333
        },
        {
          "endSeconds": 171.52,
          "startSeconds": 171.34933333333333
        },
        {
          "endSeconds": 172.032,
          "startSeconds": 171.86133333333333
        },
        {
          "endSeconds": 172.288,
          "startSeconds": 172.11733333333333
        },
        {
          "endSeconds": 173.22666666666666,
          "startSeconds": 172.45866666666666
        },
        {
          "endSeconds": 173.73866666666666,
          "startSeconds": 173.48266666666666
        },
        {
          "endSeconds": 174.42133333333334,
          "startSeconds": 174.25066666666666
        },
        {
          "endSeconds": 175.616,
          "startSeconds": 174.50666666666666
        },
        {
          "endSeconds": 176.04266666666666,
          "startSeconds": 175.78666666666666
        },
        {
          "endSeconds": 176.384,
          "startSeconds": 176.21333333333334
        },
        {
          "endSeconds": 176.81066666666666,
          "startSeconds": 176.64
        },
        {
          "endSeconds": 177.57866666666666,
          "startSeconds": 176.98133333333334
        },
        {
          "endSeconds": 178.00533333333334,
          "startSeconds": 177.74933333333334
        },
        {
          "endSeconds": 178.51733333333334,
          "startSeconds": 178.26133333333334
        },
        {
          "endSeconds": 180.39466666666667,
          "startSeconds": 179.28533333333334
        },
        {
          "endSeconds": 180.82133333333334,
          "startSeconds": 180.65066666666667
        },
        {
          "endSeconds": 181.16266666666667,
          "startSeconds": 180.992
        },
        {
          "endSeconds": 182.016,
          "startSeconds": 181.76
        },
        {
          "endSeconds": 182.86933333333334,
          "startSeconds": 182.10133333333334
        },
        {
          "endSeconds": 183.296,
          "startSeconds": 183.12533333333334
        },
        {
          "endSeconds": 184.064,
          "startSeconds": 183.89333333333335
        },
        {
          "endSeconds": 184.40533333333335,
          "startSeconds": 184.14933333333335
        },
        {
          "endSeconds": 185.17333333333335,
          "startSeconds": 184.49066666666667
        },
        {
          "endSeconds": 185.42933333333335,
          "startSeconds": 185.25866666666667
        },
        {
          "endSeconds": 186.02666666666667,
          "startSeconds": 185.77066666666667
        },
        {
          "endSeconds": 186.45333333333335,
          "startSeconds": 186.28266666666667
        },
        {
          "endSeconds": 187.56266666666667,
          "startSeconds": 186.53866666666667
        },
        {
          "endSeconds": 188.16,
          "startSeconds": 187.81866666666667
        },
        {
          "endSeconds": 188.84266666666667,
          "startSeconds": 188.672
        },
        {
          "endSeconds": 189.52533333333332,
          "startSeconds": 188.928
        },
        {
          "endSeconds": 190.72,
          "startSeconds": 190.29333333333332
        },
        {
          "endSeconds": 191.232,
          "startSeconds": 191.06133333333332
        },
        {
          "endSeconds": 192,
          "startSeconds": 191.31733333333332
        }
      ],
      "periodicityActivityRatio": 0.4004
    }
  },
  "assessment": {
    "risks": [
      "The tonal center remains provisional due to low window consensus, which may impact downstream harmonic compatibility mapping.",
      "Tempo and confidence metrics could not be fully determined, leaving rhythm-based curation parameters temporarily unverified."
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
        "score": 60,
        "rationale": "Deterministic completeness score across eight core release fields. Source-attributed values receive full credit; conflicting fields receive half credit, and absent fields receive no credit for this release."
      }
    },
    "strengths": [
      "The track maintains a strong primary genre classification alignment within Afro Soul supported by verified provider data.",
      "Acoustic feature measurements reveal a well-managed median RMS of -15.43 dBFS paired with a peak level of -3.50 dBFS.",
      "Low-band energy ratio measurements demonstrate a solid foundational weight with a median of 0.63 across the analyzed duration."
    ],
    "confidence": 0.45,
    "limitations": [
      "The tonal centre remains provisional due to low window agreement across the analysis segments.",
      "Tempo could not be determined definitively because of low transient prominence and metrical ambiguity."
    ],
    "evidenceGaps": [
      "Exact International Standard Recording Code is missing from the provided metadata records.",
      "Comprehensive label and publishing rights information is absent from all provider feeds."
    ],
    "executionPlan": {
      "days30": "During the first thirty days, audit the master audio file to correct the true peak clipping level of 0.8 dBFS and resolve provisional tonal center ambiguities through systematic multi-segment reference re-analysis.",
      "days60": "During the next sixty days, focus on solidifying metadata tagging across all digital service providers, ensuring genre classifications for Afro Soul and adjacent lanes are accurately reflected without relying on unstable provisional tempos.",
      "days90": "During the ninety-day milestone, review catalogue distribution performance metrics using verified commercial telemetry to establish concrete marketability baselines and refine future release engineering workflows."
    },
    "promotionPlan": {
      "preRelease": "During the pre-release phase for Stunixx's track Phillo, establish foundational social media content teasers highlighting the Afro Soul genre identity, engage target listener communities across digital platforms, and build anticipation ahead of the scheduled release date.",
      "postRelease": "Maintain ongoing engagement during the post-release period by sharing behind-the-scenes material, analyzing listener reception trends, encouraging playlist saves, and reinforcing the track's primary genre categorization across all active channels.",
      "contentIdeas": [
        "Share studio process breakdowns showing the creation of acoustic elements.",
        "Post lyric highlight graphics emphasizing core themes within the song.",
        "Publish short-form video clips featuring instrumental segments and mood previews.",
        "Create artist-led discussion videos explaining the inspiration behind the release."
      ],
      "releaseWindow": "Execute coordinated promotional pushes on release day and throughout the immediate release window, updating profile links, notifying core followers of availability, and deploying targeted outreach to align with listener expectations for contemporary Afro Soul releases.",
      "pitchingAngles": [
        "Highlighting contemporary Afro Soul production values and sonic characteristics.",
        "Focusing on the emotional depth and resonant vocal delivery style of the artist.",
        "Positioning the track within modern cross-genre playlists featuring Afro-R&B and Highlife elements."
      ],
      "industryPractice": "Independent artists within the Afro Soul sector typically rely on a combination of digital service provider pitching, targeted social media campaign coordination, and direct community engagement to build sustainable audience momentum without relying on speculative commercial metrics.",
      "playlistCategories": [
        "Contemporary Afro Soul Vibes",
        "Late Night R and B Essentials",
        "Global African Soundscapes"
      ]
    },
    "commercialRead": {
      "rationale": "ISRC-linked catalogue evidence supports recording identity, release context, label and DSP availability where returned. It does not establish audience or campaign performance: streams, listeners, saves, sales, revenue, playlist conversion and campaign outcomes require platform analytics for a defined reporting period. Marketability remains undetermined until such source-attributed metrics are available.",
      "marketability": "undetermined"
    },
    "evidenceLabels": [
      {
        "claim": "The track title is Phillo and the release date is 2025-08-24 based on provider reconciliation.",
        "label": "RECONCILED",
        "source": "apple_music and id3"
      },
      {
        "claim": "The integrated loudness is measured at -11.4 LUFS with a true peak value of 0.8 dBFS.",
        "label": "OBSERVED",
        "source": "uploaded_audio_master"
      },
      {
        "claim": "The primary genre is identified as Afro Soul from the Apple Music provider feed.",
        "label": "RECOGNIZED",
        "source": "apple_music"
      }
    ],
    "laneHypothesis": "The primary genre classification is Afro Soul supported by provider metadata and acoustic elements matching contemporary soulful African popular music aesthetics, adjacent to Afro-R&B, Highlife, and R&B styles without confirmed tempo markers.",
    "labelPartnerFit": {
      "partnerProfile": "Independent and boutique record labels specializing in contemporary Afro Soul, Afro-R&B, and crossover global music markets requiring culturally resonant curation and pristine master file deliveries.",
      "industryPractice": "Independent music publishers and boutique record labels routinely expect fully realized master recordings accompanied by clean metadata, verified rights ownership, and transparent streaming history before entering into serious contractual negotiations.",
      "criteriaToDemonstrate": [
        "Demonstrate consistent streaming traction across recognized global digital service providers.",
        "Provide complete and verified metadata documentation matching international industry standards precisely.",
        "Showcase clear ownership rights and unencumbered master recordings ready for immediate licensing.",
        "Present proven audience engagement metrics within designated target regional scenes."
      ],
      "diligenceBeforeContact": "Conduct thorough catalog research, verify all publishing splits, and ensure that contact submissions align directly with the specific roster focus of the target label administration team."
    },
    "listeningChecks": [
      "Verify low end translation on multiple studio monitors.",
      "Check high frequency harshness around the spectral centroid.",
      "Assess true peak distortion behavior on consumer playback devices.",
      "Evaluate vocal band energy balance during active sections."
    ],
    "releaseStrategy": {
      "priorities": [
        "Confirm and register missing international standard recording codes to ensure proper tracking across all digital service providers.",
        "Optimize artist profile metadata and ensure consistent genre tagging across secondary streaming platforms to maximize discoverability.",
        "Develop a targeted marketing campaign highlighting the Afro Soul core sound to engage current listeners and expand audience reach."
      ],
      "recommendation": "The release is currently live under the title Phillo by Stunixx as part of the Hole-Hearted EP, categorized under Afro Soul. Since distribution is already established on Apple Music, focus promotional efforts on leveraging the existing catalog presence while confirming missing metadata identifiers across remaining DSPs."
    },
    "aAndRPositioning": {
      "rationale": "The track is formally classified under Afro Soul according to the primary metadata provider Apple Music, supported by reconciliation evidence. The adjacent lanes include Afro-R&B, Highlife, and R&B, reflecting related regional and stylistic classifications without introducing unverified claims. The sonic attributes, such as the spectral centroid and dynamic profile, align with standard characteristics observed in modern soulful productions, grounding the positioning directly in verified metadata and audio measurements.",
      "primaryLane": "Afro Soul",
      "adjacentLanes": [
        "Afro-R&B",
        "Highlife",
        "R&B"
      ]
    },
    "creativeIdentity": "Operating firmly within the Afro Soul landscape, Stunixx constructs a mood defined by driving momentum and dark tonal undertones. The sonic architecture relies heavily on substantial low-band energy ratios and controlled spectral flux to establish atmosphere.",
    "executiveSummary": "Stunixx delivers a compelling Afro Soul release titled Phillo, featured on the EP Hole-Hearted. Technical signals indicate a solid foundational mix, positioning the work favorably within its primary genre classification.",
    "industryPractice": "Commercial mixing and mastering standards dictate maintaining true peaks below -1.0 dBFS to prevent inter-sample clipping on digital conversion codecs across major digital service providers. Professional workflows also utilize reference monitoring to verify translation across varied playback systems when tonal centers or tempos remain provisional.",
    "assessmentVersion": "audit-ar-v10-contract-recovery-2026-11-25",
    "referencesToVerify": [
      "Compare contemporary Afro Soul releases featuring rich vocal arrangements and warm organic instrumentation structures.",
      "Examine major streaming platform playlists dedicated specifically to Afro-R&B and contemporary soulful fusion genres.",
      "Investigate Highlife crossover productions that integrate modern R&B vocal deliveries and harmonic progressions."
    ],
    "verificationMethod": "Conduct thorough catalog cross-referencing across multiple digital streaming providers and genre-specific editorial playlists to validate stylistic placement, ensuring adherence to verified provider taxonomies and regional scene categorization standards.",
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
      "generatedAt": "2026-11-29T11:07:04.795Z",
      "promptVersion": "audit-ar-v10-contract-recovery-2026-11-25"
    },
    "humanListeningChecklist": [
      "Evaluate vocal balance and clarity carefully.",
      "Check for any digital distortion or clipping.",
      "Assess low-frequency mix translation on speakers.",
      "Verify smooth transitions between song sections.",
      "Confirm overall instrumental separation and space."
    ],
    "productionArrangementGuidance": "Address the true peak violation of 0.8 dBFS by reducing overall output limiting to achieve a safe ceiling of -1.0 dBFS for streaming compatibility. Refine the low-frequency instrumentation and transient response to solidify the provisional 100 BPM rhythm and clear up spectral masking around 1423 Hz. Ensure the arrangement balances the provisional F# major key center by carefully controlling mid-range density across all section boundaries."
  },
  "generatedAt": "2026-11-29T11:07:12.567025+00:00",
  "assessmentModel": "gemini-3.5-flash-lite",
  "tonalResolution": {
    "mode": "major",
    "tonic": "F#",
    "method": "circle_of_fifths_audio_first_v1",
    "status": "PROVISIONAL",
    "candidates": [
      {
        "mode": "major",
        "score": 1.285111,
        "tonic": "F#",
        "margin": 0,
        "pitchClass": 6,
        "bootstrapShare": 0.988281,
        "windowAgreement": 0.5
      },
      {
        "mode": "minor",
        "score": 1.096151,
        "tonic": "F#",
        "margin": 0.147038,
        "pitchClass": 6,
        "bootstrapShare": 0,
        "windowAgreement": 0.125
      },
      {
        "mode": "minor",
        "score": 1.058342,
        "tonic": "A#",
        "margin": 0.176459,
        "pitchClass": 10,
        "bootstrapShare": 0.011719,
        "windowAgreement": 0.25
      },
      {
        "mode": "minor",
        "score": 0.981213,
        "tonic": "D#",
        "margin": 0.236476,
        "pitchClass": 3,
        "bootstrapShare": 0,
        "windowAgreement": 0.0625
      },
      {
        "mode": "major",
        "score": 0.882374,
        "tonic": "B",
        "margin": 0.313387,
        "pitchClass": 11,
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
      "LOW_WINDOW_CONSENSUS"
    ],
    "meanSalience": 0.261287,
    "bootstrapShare": 0.988281,
    "runnerUpMargin": 0.147038,
    "windowAgreement": 0.5,
    "validWindowCount": 16,
    "downbeatAnchorWindowCount": 0,
    "cadenceWeightedWindowCount": 0
  },
  "assessmentStatus": "completed",
  "assessmentProvider": "groq",
  "vocalAndSectionPageData": {
    "method": "autocorrelation_voiced_periodicity",
    "status": "signal_diagnostics_only",
    "labelBasis": "Section boundaries use windowed spectral-flux novelty, RMS level changes, chroma movement and vocal-band activity changes. Labels use track position and repeated-section similarity; all labels are provisional.",
    "provenance": "SIGNAL_DERIVED_NO_STEM_WORKER",
    "limitations": [
      "Vocal-band activity and 70–500 Hz F0 candidates are inferred from the mixed uploaded master; this is not proof of human vocals, and instruments can produce similar energy and periodicity.",
      "No source separation or human-voice classifier is used; singing versus rap, lead versus backing, singer count, lyrics and delivery quality are not determined.",
      "Arrangement labels and transition triggers are deterministic provisional hypotheses and require human listening confirmation."
    ],
    "sampledFrames": 512,
    "schemaVersion": "1.0.0",
    "voicePresence": "undetermined",
    "analysisReason": "Percentage counts windows exceeding provisional 250–3500 Hz band-salience and spectral-harmonicity thresholds; it is not a calibrated probability of human vocals.",
    "analysisStatus": "MEASURED_SIGNAL",
    "periodicFrames": 205,
    "vocalF0RangeHz": {
      "p10": 95.5,
      "p90": 276.3
    },
    "vocalMedianF0Hz": 174.7,
    "inferredSections": [
      {
        "index": 1,
        "label": "Intro",
        "endSeconds": 2.474666666666667,
        "provisional": true,
        "startSeconds": 0
      },
      {
        "index": 2,
        "label": "Verse 1",
        "endSeconds": 9.045333333333334,
        "provisional": true,
        "startSeconds": 2.474666666666667
      },
      {
        "index": 3,
        "label": "Chorus",
        "endSeconds": 19.882666666666665,
        "provisional": true,
        "startSeconds": 9.045333333333334
      },
      {
        "index": 4,
        "label": "Final chorus",
        "endSeconds": 25.344,
        "provisional": true,
        "startSeconds": 19.882666666666665
      },
      {
        "index": 5,
        "label": "Final chorus",
        "endSeconds": 31.232,
        "provisional": true,
        "startSeconds": 25.344
      },
      {
        "index": 6,
        "label": "Final chorus",
        "endSeconds": 40.27733333333333,
        "provisional": true,
        "startSeconds": 31.232
      },
      {
        "index": 7,
        "label": "Bridge",
        "endSeconds": 50.26133333333333,
        "provisional": true,
        "startSeconds": 40.27733333333333
      },
      {
        "index": 8,
        "label": "Bridge",
        "endSeconds": 55.97866666666667,
        "provisional": true,
        "startSeconds": 50.26133333333333
      },
      {
        "index": 9,
        "label": "Final chorus",
        "endSeconds": 65.536,
        "provisional": true,
        "startSeconds": 55.97866666666667
      },
      {
        "index": 10,
        "label": "Final chorus",
        "endSeconds": 78.67733333333334,
        "provisional": true,
        "startSeconds": 65.536
      },
      {
        "index": 11,
        "label": "Final chorus",
        "endSeconds": 86.272,
        "provisional": true,
        "startSeconds": 78.67733333333334
      },
      {
        "index": 12,
        "label": "Final chorus",
        "endSeconds": 94.03733333333334,
        "provisional": true,
        "startSeconds": 86.272
      },
      {
        "index": 13,
        "label": "Bridge",
        "endSeconds": 99.15733333333333,
        "provisional": true,
        "startSeconds": 94.03733333333334
      },
      {
        "index": 14,
        "label": "Bridge",
        "endSeconds": 113.57866666666666,
        "provisional": true,
        "startSeconds": 99.15733333333333
      },
      {
        "index": 15,
        "label": "Bridge",
        "endSeconds": 122.70933333333333,
        "provisional": true,
        "startSeconds": 113.57866666666666
      },
      {
        "index": 16,
        "label": "Bridge",
        "endSeconds": 127.82933333333334,
        "provisional": true,
        "startSeconds": 122.70933333333333
      },
      {
        "index": 17,
        "label": "Bridge",
        "endSeconds": 137.55733333333333,
        "provisional": true,
        "startSeconds": 127.82933333333334
      },
      {
        "index": 18,
        "label": "Bridge",
        "endSeconds": 146.26133333333334,
        "provisional": true,
        "startSeconds": 137.55733333333333
      },
      {
        "index": 19,
        "label": "Bridge",
        "endSeconds": 151.97866666666667,
        "provisional": true,
        "startSeconds": 146.26133333333334
      },
      {
        "index": 20,
        "label": "Final chorus",
        "endSeconds": 161.536,
        "provisional": true,
        "startSeconds": 151.97866666666667
      },
      {
        "index": 21,
        "label": "Final chorus",
        "endSeconds": 171.008,
        "provisional": true,
        "startSeconds": 161.536
      },
      {
        "index": 22,
        "label": "Final chorus",
        "endSeconds": 184.23466666666667,
        "provisional": true,
        "startSeconds": 171.008
      },
      {
        "index": 23,
        "label": "Final chorus",
        "endSeconds": 189.952,
        "provisional": true,
        "startSeconds": 184.23466666666667
      },
      {
        "index": 24,
        "label": "Outro",
        "endSeconds": 192.048,
        "provisional": true,
        "startSeconds": 189.952
      }
    ],
    "vocalPresencePct": 41.4,
    "activeWindowCount": 931,
    "lowerFundamentalHz": 87.84886217260626,
    "upperFundamentalHz": 287.2376630743051,
    "analysisWindowCount": 2249,
    "detectedTransitions": [
      {
        "id": "T1",
        "reason": "Energy drop",
        "toLabel": "Verse 1",
        "fromLabel": "Intro",
        "timestampSeconds": 2.474666666666667
      },
      {
        "id": "T2",
        "reason": "Energy rise",
        "toLabel": "Chorus",
        "fromLabel": "Verse 1",
        "timestampSeconds": 9.045333333333334
      },
      {
        "id": "T3",
        "reason": "Energy drop",
        "toLabel": "Final chorus",
        "fromLabel": "Chorus",
        "timestampSeconds": 19.882666666666665
      },
      {
        "id": "T4",
        "reason": "Energy rise",
        "toLabel": "Final chorus",
        "fromLabel": "Final chorus",
        "timestampSeconds": 25.344
      },
      {
        "id": "T5",
        "reason": "Energy drop",
        "toLabel": "Final chorus",
        "fromLabel": "Final chorus",
        "timestampSeconds": 31.232
      },
      {
        "id": "T6",
        "reason": "Energy drop",
        "toLabel": "Bridge",
        "fromLabel": "Final chorus",
        "timestampSeconds": 40.27733333333333
      },
      {
        "id": "T7",
        "reason": "Energy rise",
        "toLabel": "Bridge",
        "fromLabel": "Bridge",
        "timestampSeconds": 50.26133333333333
      },
      {
        "id": "T8",
        "reason": "Energy rise",
        "toLabel": "Final chorus",
        "fromLabel": "Bridge",
        "timestampSeconds": 55.97866666666667
      },
      {
        "id": "T9",
        "reason": "Energy rise",
        "toLabel": "Final chorus",
        "fromLabel": "Final chorus",
        "timestampSeconds": 65.536
      },
      {
        "id": "T10",
        "reason": "Energy drop",
        "toLabel": "Final chorus",
        "fromLabel": "Final chorus",
        "timestampSeconds": 78.67733333333334
      },
      {
        "id": "T11",
        "reason": "Energy rise",
        "toLabel": "Final chorus",
        "fromLabel": "Final chorus",
        "timestampSeconds": 86.272
      },
      {
        "id": "T12",
        "reason": "Energy rise",
        "toLabel": "Bridge",
        "fromLabel": "Final chorus",
        "timestampSeconds": 94.03733333333334
      },
      {
        "id": "T13",
        "reason": "Energy rise",
        "toLabel": "Bridge",
        "fromLabel": "Bridge",
        "timestampSeconds": 99.15733333333333
      },
      {
        "id": "T14",
        "reason": "Energy rise",
        "toLabel": "Bridge",
        "fromLabel": "Bridge",
        "timestampSeconds": 113.57866666666666
      },
      {
        "id": "T15",
        "reason": "Energy rise",
        "toLabel": "Bridge",
        "fromLabel": "Bridge",
        "timestampSeconds": 122.70933333333333
      },
      {
        "id": "T16",
        "reason": "Energy drop",
        "toLabel": "Bridge",
        "fromLabel": "Bridge",
        "timestampSeconds": 127.82933333333334
      },
      {
        "id": "T17",
        "reason": "Energy rise",
        "toLabel": "Bridge",
        "fromLabel": "Bridge",
        "timestampSeconds": 137.55733333333333
      },
      {
        "id": "T18",
        "reason": "Energy rise",
        "toLabel": "Bridge",
        "fromLabel": "Bridge",
        "timestampSeconds": 146.26133333333334
      },
      {
        "id": "T19",
        "reason": "Energy rise",
        "toLabel": "Final chorus",
        "fromLabel": "Bridge",
        "timestampSeconds": 151.97866666666667
      },
      {
        "id": "T20",
        "reason": "Energy rise",
        "toLabel": "Final chorus",
        "fromLabel": "Final chorus",
        "timestampSeconds": 161.536
      },
      {
        "id": "T21",
        "reason": "Energy drop",
        "toLabel": "Final chorus",
        "fromLabel": "Final chorus",
        "timestampSeconds": 171.008
      },
      {
        "id": "T22",
        "reason": "Energy drop",
        "toLabel": "Final chorus",
        "fromLabel": "Final chorus",
        "timestampSeconds": 184.23466666666667
      },
      {
        "id": "T23",
        "reason": "Energy rise",
        "toLabel": "Outro",
        "fromLabel": "Final chorus",
        "timestampSeconds": 189.952
      }
    ],
    "medianFundamentalHz": 179.1044776119403,
    "vocalActivityStatus": "SIGNAL_ACTIVITY_DETECTED",
    "vocalBandEnergyDbfs": -20.1,
    "vocalActivityIntervals": [
      {
        "endSeconds": 2.986666666666667,
        "startSeconds": 0
      },
      {
        "endSeconds": 3.584,
        "startSeconds": 3.2426666666666666
      },
      {
        "endSeconds": 4.010666666666666,
        "startSeconds": 3.6693333333333333
      },
      {
        "endSeconds": 4.352,
        "startSeconds": 4.096
      },
      {
        "endSeconds": 5.290666666666667,
        "startSeconds": 4.693333333333333
      },
      {
        "endSeconds": 6.741333333333333,
        "startSeconds": 5.717333333333333
      },
      {
        "endSeconds": 7.168,
        "startSeconds": 6.912
      },
      {
        "endSeconds": 7.765333333333333,
        "startSeconds": 7.594666666666667
      },
      {
        "endSeconds": 8.533333333333333,
        "startSeconds": 8.021333333333333
      },
      {
        "endSeconds": 8.96,
        "startSeconds": 8.789333333333333
      },
      {
        "endSeconds": 15.104,
        "startSeconds": 9.216
      },
      {
        "endSeconds": 16.72533333333333,
        "startSeconds": 15.274666666666667
      },
      {
        "endSeconds": 17.322666666666667,
        "startSeconds": 16.810666666666666
      },
      {
        "endSeconds": 19.11466666666667,
        "startSeconds": 17.493333333333332
      },
      {
        "endSeconds": 20.309333333333335,
        "startSeconds": 19.2
      },
      {
        "endSeconds": 20.82133333333333,
        "startSeconds": 20.394666666666666
      },
      {
        "endSeconds": 21.589333333333332,
        "startSeconds": 20.906666666666666
      },
      {
        "endSeconds": 21.845333333333333,
        "startSeconds": 21.674666666666667
      },
      {
        "endSeconds": 22.357333333333333,
        "startSeconds": 22.186666666666667
      },
      {
        "endSeconds": 23.21066666666667,
        "startSeconds": 22.442666666666668
      },
      {
        "endSeconds": 23.637333333333334,
        "startSeconds": 23.296
      },
      {
        "endSeconds": 25.856,
        "startSeconds": 23.722666666666665
      },
      {
        "endSeconds": 27.904,
        "startSeconds": 26.112
      },
      {
        "endSeconds": 28.330666666666666,
        "startSeconds": 28.16
      },
      {
        "endSeconds": 28.75733333333333,
        "startSeconds": 28.501333333333335
      },
      {
        "endSeconds": 29.098666666666666,
        "startSeconds": 28.842666666666666
      },
      {
        "endSeconds": 29.952,
        "startSeconds": 29.184
      },
      {
        "endSeconds": 30.208,
        "startSeconds": 30.037333333333333
      },
      {
        "endSeconds": 30.72,
        "startSeconds": 30.464
      },
      {
        "endSeconds": 31.573333333333334,
        "startSeconds": 30.890666666666668
      },
      {
        "endSeconds": 32.68266666666667,
        "startSeconds": 31.744
      },
      {
        "endSeconds": 33.19466666666667,
        "startSeconds": 33.024
      },
      {
        "endSeconds": 33.536,
        "startSeconds": 33.28
      },
      {
        "endSeconds": 34.048,
        "startSeconds": 33.62133333333333
      },
      {
        "endSeconds": 34.304,
        "startSeconds": 34.13333333333333
      },
      {
        "endSeconds": 35.157333333333334,
        "startSeconds": 34.56
      },
      {
        "endSeconds": 35.84,
        "startSeconds": 35.328
      },
      {
        "endSeconds": 36.437333333333335,
        "startSeconds": 36.181333333333335
      },
      {
        "endSeconds": 37.376,
        "startSeconds": 36.608
      },
      {
        "endSeconds": 38.31466666666667,
        "startSeconds": 37.461333333333336
      },
      {
        "endSeconds": 38.82666666666667,
        "startSeconds": 38.4
      },
      {
        "endSeconds": 39.25333333333333,
        "startSeconds": 38.912
      },
      {
        "endSeconds": 40.27733333333333,
        "startSeconds": 40.10666666666667
      },
      {
        "endSeconds": 41.04533333333333,
        "startSeconds": 40.87466666666667
      },
      {
        "endSeconds": 41.64266666666666,
        "startSeconds": 41.38666666666666
      },
      {
        "endSeconds": 41.984,
        "startSeconds": 41.81333333333333
      },
      {
        "endSeconds": 43.178666666666665,
        "startSeconds": 42.496
      },
      {
        "endSeconds": 43.605333333333334,
        "startSeconds": 43.264
      },
      {
        "endSeconds": 44.373333333333335,
        "startSeconds": 44.117333333333335
      },
      {
        "endSeconds": 45.056,
        "startSeconds": 44.885333333333335
      },
      {
        "endSeconds": 45.73866666666667,
        "startSeconds": 45.397333333333336
      },
      {
        "endSeconds": 46.336,
        "startSeconds": 46.165333333333336
      },
      {
        "endSeconds": 46.76266666666667,
        "startSeconds": 46.592
      },
      {
        "endSeconds": 47.616,
        "startSeconds": 47.36
      },
      {
        "endSeconds": 47.872,
        "startSeconds": 47.70133333333333
      },
      {
        "endSeconds": 48.46933333333333,
        "startSeconds": 47.95733333333333
      },
      {
        "endSeconds": 49.23733333333333,
        "startSeconds": 48.72533333333333
      },
      {
        "endSeconds": 49.92,
        "startSeconds": 49.74933333333333
      },
      {
        "endSeconds": 50.26133333333333,
        "startSeconds": 50.090666666666664
      },
      {
        "endSeconds": 50.602666666666664,
        "startSeconds": 50.346666666666664
      },
      {
        "endSeconds": 51.541333333333334,
        "startSeconds": 51.370666666666665
      },
      {
        "endSeconds": 53.16266666666667,
        "startSeconds": 52.138666666666666
      },
      {
        "endSeconds": 53.67466666666667,
        "startSeconds": 53.333333333333336
      },
      {
        "endSeconds": 54.69866666666667,
        "startSeconds": 54.528
      },
      {
        "endSeconds": 55.12533333333333,
        "startSeconds": 54.86933333333333
      },
      {
        "endSeconds": 55.63733333333333,
        "startSeconds": 55.46666666666667
      },
      {
        "endSeconds": 56.40533333333333,
        "startSeconds": 56.14933333333333
      },
      {
        "endSeconds": 56.832,
        "startSeconds": 56.66133333333333
      },
      {
        "endSeconds": 57.51466666666666,
        "startSeconds": 56.91733333333333
      },
      {
        "endSeconds": 58.19733333333333,
        "startSeconds": 57.6
      },
      {
        "endSeconds": 58.965333333333334,
        "startSeconds": 58.794666666666664
      },
      {
        "endSeconds": 59.221333333333334,
        "startSeconds": 59.050666666666665
      },
      {
        "endSeconds": 59.904,
        "startSeconds": 59.648
      },
      {
        "endSeconds": 60.416,
        "startSeconds": 59.989333333333335
      },
      {
        "endSeconds": 61.61066666666667,
        "startSeconds": 61.013333333333335
      },
      {
        "endSeconds": 61.952,
        "startSeconds": 61.781333333333336
      },
      {
        "endSeconds": 62.976,
        "startSeconds": 62.037333333333336
      },
      {
        "endSeconds": 64.256,
        "startSeconds": 64.08533333333334
      },
      {
        "endSeconds": 64.768,
        "startSeconds": 64.512
      },
      {
        "endSeconds": 65.19466666666666,
        "startSeconds": 64.85333333333334
      },
      {
        "endSeconds": 65.96266666666666,
        "startSeconds": 65.792
      },
      {
        "endSeconds": 66.38933333333334,
        "startSeconds": 66.13333333333334
      },
      {
        "endSeconds": 67.072,
        "startSeconds": 66.56
      },
      {
        "endSeconds": 67.75466666666667,
        "startSeconds": 67.15733333333333
      },
      {
        "endSeconds": 68.608,
        "startSeconds": 68.18133333333333
      },
      {
        "endSeconds": 69.97333333333333,
        "startSeconds": 69.29066666666667
      },
      {
        "endSeconds": 70.48533333333333,
        "startSeconds": 70.31466666666667
      },
      {
        "endSeconds": 70.74133333333333,
        "startSeconds": 70.57066666666667
      },
      {
        "endSeconds": 71.25333333333333,
        "startSeconds": 71.08266666666667
      },
      {
        "endSeconds": 71.50933333333333,
        "startSeconds": 71.33866666666667
      },
      {
        "endSeconds": 71.936,
        "startSeconds": 71.59466666666667
      },
      {
        "endSeconds": 72.61866666666667,
        "startSeconds": 72.02133333333333
      },
      {
        "endSeconds": 72.87466666666667,
        "startSeconds": 72.704
      },
      {
        "endSeconds": 73.472,
        "startSeconds": 73.216
      },
      {
        "endSeconds": 73.89866666666667,
        "startSeconds": 73.728
      },
      {
        "endSeconds": 74.32533333333333,
        "startSeconds": 74.06933333333333
      },
      {
        "endSeconds": 74.66666666666667,
        "startSeconds": 74.41066666666667
      },
      {
        "endSeconds": 75.264,
        "startSeconds": 75.09333333333333
      },
      {
        "endSeconds": 75.52,
        "startSeconds": 75.34933333333333
      },
      {
        "endSeconds": 76.032,
        "startSeconds": 75.86133333333333
      },
      {
        "endSeconds": 76.288,
        "startSeconds": 76.11733333333333
      },
      {
        "endSeconds": 76.71466666666667,
        "startSeconds": 76.45866666666667
      },
      {
        "endSeconds": 77.22666666666667,
        "startSeconds": 76.8
      },
      {
        "endSeconds": 77.824,
        "startSeconds": 77.312
      },
      {
        "endSeconds": 78.67733333333334,
        "startSeconds": 77.99466666666666
      },
      {
        "endSeconds": 79.95733333333334,
        "startSeconds": 79.18933333333334
      },
      {
        "endSeconds": 81.49333333333334,
        "startSeconds": 80.04266666666666
      },
      {
        "endSeconds": 82.688,
        "startSeconds": 81.57866666666666
      },
      {
        "endSeconds": 83.54133333333333,
        "startSeconds": 82.77333333333333
      },
      {
        "endSeconds": 83.88266666666667,
        "startSeconds": 83.62666666666667
      },
      {
        "endSeconds": 84.992,
        "startSeconds": 83.968
      },
      {
        "endSeconds": 85.93066666666667,
        "startSeconds": 85.16266666666667
      },
      {
        "endSeconds": 86.272,
        "startSeconds": 86.10133333333333
      },
      {
        "endSeconds": 87.12533333333333,
        "startSeconds": 86.35733333333333
      },
      {
        "endSeconds": 87.97866666666667,
        "startSeconds": 87.552
      },
      {
        "endSeconds": 88.32,
        "startSeconds": 88.064
      },
      {
        "endSeconds": 89.25866666666667,
        "startSeconds": 88.74666666666667
      },
      {
        "endSeconds": 89.94133333333333,
        "startSeconds": 89.42933333333333
      },
      {
        "endSeconds": 90.19733333333333,
        "startSeconds": 90.02666666666667
      },
      {
        "endSeconds": 91.648,
        "startSeconds": 90.28266666666667
      },
      {
        "endSeconds": 93.09866666666667,
        "startSeconds": 91.73333333333333
      },
      {
        "endSeconds": 93.952,
        "startSeconds": 93.52533333333334
      },
      {
        "endSeconds": 95.57333333333334,
        "startSeconds": 94.208
      },
      {
        "endSeconds": 95.91466666666666,
        "startSeconds": 95.65866666666666
      },
      {
        "endSeconds": 96.85333333333334,
        "startSeconds": 96.68266666666666
      },
      {
        "endSeconds": 97.62133333333334,
        "startSeconds": 97.45066666666666
      },
      {
        "endSeconds": 97.87733333333334,
        "startSeconds": 97.70666666666666
      },
      {
        "endSeconds": 98.304,
        "startSeconds": 98.048
      },
      {
        "endSeconds": 98.816,
        "startSeconds": 98.38933333333334
      },
      {
        "endSeconds": 99.15733333333333,
        "startSeconds": 98.90133333333333
      },
      {
        "endSeconds": 100.01066666666667,
        "startSeconds": 99.84
      },
      {
        "endSeconds": 100.26666666666667,
        "startSeconds": 100.096
      },
      {
        "endSeconds": 100.69333333333333,
        "startSeconds": 100.52266666666667
      },
      {
        "endSeconds": 101.20533333333333,
        "startSeconds": 100.94933333333333
      },
      {
        "endSeconds": 102.4,
        "startSeconds": 102.22933333333333
      },
      {
        "endSeconds": 102.656,
        "startSeconds": 102.48533333333333
      },
      {
        "endSeconds": 103.59466666666667,
        "startSeconds": 102.912
      },
      {
        "endSeconds": 103.936,
        "startSeconds": 103.76533333333333
      },
      {
        "endSeconds": 104.36266666666667,
        "startSeconds": 104.192
      },
      {
        "endSeconds": 104.78933333333333,
        "startSeconds": 104.61866666666667
      },
      {
        "endSeconds": 105.13066666666667,
        "startSeconds": 104.96
      },
      {
        "endSeconds": 106.06933333333333,
        "startSeconds": 105.30133333333333
      },
      {
        "endSeconds": 107.52,
        "startSeconds": 107.34933333333333
      },
      {
        "endSeconds": 108.37333333333333,
        "startSeconds": 107.69066666666667
      },
      {
        "endSeconds": 108.71466666666667,
        "startSeconds": 108.544
      },
      {
        "endSeconds": 109.14133333333334,
        "startSeconds": 108.97066666666667
      },
      {
        "endSeconds": 109.90933333333334,
        "startSeconds": 109.73866666666666
      },
      {
        "endSeconds": 110.592,
        "startSeconds": 110.42133333333334
      },
      {
        "endSeconds": 112.29866666666666,
        "startSeconds": 112.128
      },
      {
        "endSeconds": 112.72533333333334,
        "startSeconds": 112.46933333333334
      },
      {
        "endSeconds": 113.06666666666666,
        "startSeconds": 112.81066666666666
      },
      {
        "endSeconds": 114.432,
        "startSeconds": 114.26133333333334
      },
      {
        "endSeconds": 115.62666666666667,
        "startSeconds": 114.85866666666666
      },
      {
        "endSeconds": 116.05333333333333,
        "startSeconds": 115.712
      },
      {
        "endSeconds": 116.82133333333333,
        "startSeconds": 116.65066666666667
      },
      {
        "endSeconds": 117.76,
        "startSeconds": 116.90666666666667
      },
      {
        "endSeconds": 118.272,
        "startSeconds": 118.10133333333333
      },
      {
        "endSeconds": 118.784,
        "startSeconds": 118.61333333333333
      },
      {
        "endSeconds": 119.552,
        "startSeconds": 119.296
      },
      {
        "endSeconds": 119.808,
        "startSeconds": 119.63733333333333
      },
      {
        "endSeconds": 120.40533333333333,
        "startSeconds": 119.97866666666667
      },
      {
        "endSeconds": 121.088,
        "startSeconds": 120.91733333333333
      },
      {
        "endSeconds": 121.856,
        "startSeconds": 121.68533333333333
      },
      {
        "endSeconds": 122.624,
        "startSeconds": 122.112
      },
      {
        "endSeconds": 123.136,
        "startSeconds": 122.96533333333333
      },
      {
        "endSeconds": 123.56266666666667,
        "startSeconds": 123.392
      },
      {
        "endSeconds": 123.98933333333333,
        "startSeconds": 123.648
      },
      {
        "endSeconds": 124.33066666666667,
        "startSeconds": 124.16
      },
      {
        "endSeconds": 124.672,
        "startSeconds": 124.50133333333333
      },
      {
        "endSeconds": 125.09866666666667,
        "startSeconds": 124.75733333333334
      },
      {
        "endSeconds": 125.952,
        "startSeconds": 125.61066666666666
      },
      {
        "endSeconds": 126.72,
        "startSeconds": 126.54933333333334
      },
      {
        "endSeconds": 127.40266666666666,
        "startSeconds": 126.89066666666666
      },
      {
        "endSeconds": 128.34133333333332,
        "startSeconds": 128.17066666666668
      },
      {
        "endSeconds": 129.536,
        "startSeconds": 128.93866666666668
      },
      {
        "endSeconds": 130.13333333333333,
        "startSeconds": 129.62133333333333
      },
      {
        "endSeconds": 131.24266666666668,
        "startSeconds": 131.072
      },
      {
        "endSeconds": 131.49866666666668,
        "startSeconds": 131.328
      },
      {
        "endSeconds": 131.92533333333333,
        "startSeconds": 131.66933333333333
      },
      {
        "endSeconds": 132.26666666666668,
        "startSeconds": 132.01066666666668
      },
      {
        "endSeconds": 132.864,
        "startSeconds": 132.69333333333333
      },
      {
        "endSeconds": 133.632,
        "startSeconds": 133.46133333333333
      },
      {
        "endSeconds": 133.888,
        "startSeconds": 133.71733333333333
      },
      {
        "endSeconds": 134.31466666666665,
        "startSeconds": 134.05866666666665
      },
      {
        "endSeconds": 134.74133333333333,
        "startSeconds": 134.4
      },
      {
        "endSeconds": 135.25333333333333,
        "startSeconds": 134.912
      },
      {
        "endSeconds": 136.02133333333333,
        "startSeconds": 135.85066666666665
      },
      {
        "endSeconds": 136.448,
        "startSeconds": 136.10666666666665
      },
      {
        "endSeconds": 137.984,
        "startSeconds": 137.728
      },
      {
        "endSeconds": 138.752,
        "startSeconds": 138.496
      },
      {
        "endSeconds": 139.60533333333333,
        "startSeconds": 138.83733333333333
      },
      {
        "endSeconds": 139.86133333333333,
        "startSeconds": 139.69066666666666
      },
      {
        "endSeconds": 140.37333333333333,
        "startSeconds": 140.032
      },
      {
        "endSeconds": 141.824,
        "startSeconds": 141.39733333333334
      },
      {
        "endSeconds": 142.336,
        "startSeconds": 142.16533333333334
      },
      {
        "endSeconds": 142.76266666666666,
        "startSeconds": 142.592
      },
      {
        "endSeconds": 143.18933333333334,
        "startSeconds": 143.01866666666666
      },
      {
        "endSeconds": 143.53066666666666,
        "startSeconds": 143.36
      },
      {
        "endSeconds": 144.384,
        "startSeconds": 143.95733333333334
      },
      {
        "endSeconds": 145.152,
        "startSeconds": 144.55466666666666
      },
      {
        "endSeconds": 145.92,
        "startSeconds": 145.74933333333334
      },
      {
        "endSeconds": 146.60266666666666,
        "startSeconds": 146.34666666666666
      },
      {
        "endSeconds": 147.54133333333334,
        "startSeconds": 147.37066666666666
      },
      {
        "endSeconds": 149.16266666666667,
        "startSeconds": 148.13866666666667
      },
      {
        "endSeconds": 149.67466666666667,
        "startSeconds": 149.33333333333334
      },
      {
        "endSeconds": 150.69866666666667,
        "startSeconds": 150.528
      },
      {
        "endSeconds": 151.12533333333334,
        "startSeconds": 150.86933333333334
      },
      {
        "endSeconds": 152.32,
        "startSeconds": 152.14933333333335
      },
      {
        "endSeconds": 152.832,
        "startSeconds": 152.66133333333335
      },
      {
        "endSeconds": 153.088,
        "startSeconds": 152.91733333333335
      },
      {
        "endSeconds": 153.51466666666667,
        "startSeconds": 153.25866666666667
      },
      {
        "endSeconds": 154.19733333333335,
        "startSeconds": 153.6
      },
      {
        "endSeconds": 154.45333333333335,
        "startSeconds": 154.28266666666667
      },
      {
        "endSeconds": 155.22133333333332,
        "startSeconds": 154.79466666666667
      },
      {
        "endSeconds": 155.904,
        "startSeconds": 155.73333333333332
      },
      {
        "endSeconds": 156.416,
        "startSeconds": 155.98933333333332
      },
      {
        "endSeconds": 156.84266666666667,
        "startSeconds": 156.58666666666667
      },
      {
        "endSeconds": 157.61066666666667,
        "startSeconds": 157.01333333333332
      },
      {
        "endSeconds": 158.37866666666667,
        "startSeconds": 157.78133333333332
      },
      {
        "endSeconds": 158.976,
        "startSeconds": 158.464
      },
      {
        "endSeconds": 159.744,
        "startSeconds": 159.31733333333332
      },
      {
        "endSeconds": 160.256,
        "startSeconds": 160.08533333333332
      },
      {
        "endSeconds": 161.19466666666668,
        "startSeconds": 160.512
      },
      {
        "endSeconds": 161.96266666666668,
        "startSeconds": 161.792
      },
      {
        "endSeconds": 162.38933333333333,
        "startSeconds": 162.048
      },
      {
        "endSeconds": 163.072,
        "startSeconds": 162.56
      },
      {
        "endSeconds": 163.75466666666668,
        "startSeconds": 163.15733333333333
      },
      {
        "endSeconds": 164.608,
        "startSeconds": 164.18133333333333
      },
      {
        "endSeconds": 165.97333333333333,
        "startSeconds": 165.29066666666668
      },
      {
        "endSeconds": 166.48533333333333,
        "startSeconds": 166.31466666666665
      },
      {
        "endSeconds": 167.50933333333333,
        "startSeconds": 166.57066666666665
      },
      {
        "endSeconds": 167.936,
        "startSeconds": 167.59466666666665
      },
      {
        "endSeconds": 168.192,
        "startSeconds": 168.02133333333333
      },
      {
        "endSeconds": 168.61866666666666,
        "startSeconds": 168.27733333333333
      },
      {
        "endSeconds": 169.13066666666666,
        "startSeconds": 168.704
      },
      {
        "endSeconds": 169.472,
        "startSeconds": 169.216
      },
      {
        "endSeconds": 169.89866666666666,
        "startSeconds": 169.728
      },
      {
        "endSeconds": 170.32533333333333,
        "startSeconds": 170.06933333333333
      },
      {
        "endSeconds": 170.83733333333333,
        "startSeconds": 170.41066666666666
      },
      {
        "endSeconds": 171.264,
        "startSeconds": 171.09333333333333
      },
      {
        "endSeconds": 171.52,
        "startSeconds": 171.34933333333333
      },
      {
        "endSeconds": 172.032,
        "startSeconds": 171.86133333333333
      },
      {
        "endSeconds": 172.288,
        "startSeconds": 172.11733333333333
      },
      {
        "endSeconds": 173.22666666666666,
        "startSeconds": 172.45866666666666
      },
      {
        "endSeconds": 173.73866666666666,
        "startSeconds": 173.48266666666666
      },
      {
        "endSeconds": 174.42133333333334,
        "startSeconds": 174.25066666666666
      },
      {
        "endSeconds": 175.616,
        "startSeconds": 174.50666666666666
      },
      {
        "endSeconds": 176.04266666666666,
        "startSeconds": 175.78666666666666
      },
      {
        "endSeconds": 176.384,
        "startSeconds": 176.21333333333334
      },
      {
        "endSeconds": 176.81066666666666,
        "startSeconds": 176.64
      },
      {
        "endSeconds": 177.57866666666666,
        "startSeconds": 176.98133333333334
      },
      {
        "endSeconds": 178.00533333333334,
        "startSeconds": 177.74933333333334
      },
      {
        "endSeconds": 178.51733333333334,
        "startSeconds": 178.26133333333334
      },
      {
        "endSeconds": 180.39466666666667,
        "startSeconds": 179.28533333333334
      },
      {
        "endSeconds": 180.82133333333334,
        "startSeconds": 180.65066666666667
      },
      {
        "endSeconds": 181.16266666666667,
        "startSeconds": 180.992
      },
      {
        "endSeconds": 182.016,
        "startSeconds": 181.76
      },
      {
        "endSeconds": 182.86933333333334,
        "startSeconds": 182.10133333333334
      },
      {
        "endSeconds": 183.296,
        "startSeconds": 183.12533333333334
      },
      {
        "endSeconds": 184.064,
        "startSeconds": 183.89333333333335
      },
      {
        "endSeconds": 184.40533333333335,
        "startSeconds": 184.14933333333335
      },
      {
        "endSeconds": 185.17333333333335,
        "startSeconds": 184.49066666666667
      },
      {
        "endSeconds": 185.42933333333335,
        "startSeconds": 185.25866666666667
      },
      {
        "endSeconds": 186.02666666666667,
        "startSeconds": 185.77066666666667
      },
      {
        "endSeconds": 186.45333333333335,
        "startSeconds": 186.28266666666667
      },
      {
        "endSeconds": 187.56266666666667,
        "startSeconds": 186.53866666666667
      },
      {
        "endSeconds": 188.16,
        "startSeconds": 187.81866666666667
      },
      {
        "endSeconds": 188.84266666666667,
        "startSeconds": 188.672
      },
      {
        "endSeconds": 189.52533333333332,
        "startSeconds": 188.928
      },
      {
        "endSeconds": 190.72,
        "startSeconds": 190.29333333333332
      },
      {
        "endSeconds": 191.232,
        "startSeconds": 191.06133333333332
      },
      {
        "endSeconds": 192,
        "startSeconds": 191.31733333333332
      }
    ],
    "periodicityActivityRatio": 0.4004
  }
};
/* Synthetic fixture-only evidence annotations for renderer contract tests; not production measurements. */
const philloFixtureCueContributions = {
  stem: 0, f0: 0.72, formant: 0.68, syllabic: 0.61,
  consonant: 0.24, stereo: 0.66, instrumentCounterEvidence: 0.14
};
philloAuditInput.vocalAndSectionPageData = {
  ...philloAuditInput.vocalAndSectionPageData,
  analysisMode: "MIXED_MASTER_ONLY",
  vocalConfidenceStatus: "PROVISIONAL",
  humanArrangementReview: {
    auditId: "45cdc1e9-547f-40e4-a5da-d7a357d71523",
    source: "USER_REVIEW",
    status: "CONFIRMED",
    scope: "terminal_sections",
    reason: "Fixture-only representation of the user's listening review; not a DSP classification.",
    sections: [
      { label: "Final Chorus", startSeconds: 159.289, endSeconds: 179.397 },
      { label: "Outro", startSeconds: 179.397, endSeconds: 192.037 }
    ]
  },
  arrangementForm: { status: "NOT_VERSE_CHORUS", reason: "Synthetic fixture repeats do not establish a verse/chorus form." },
  identityAssessment: { leadBacking: "NOT_ASSESSED", singerCount: "NOT_ASSESSED", delivery: "NOT_ASSESSED" },
  frameCueContributions: philloAuditInput.vocalAndSectionPageData.vocalActivityIntervals.map((interval, index) => ({
    startSeconds: interval.startSeconds, endSeconds: interval.endSeconds,
    verdict: "vocal_like", activeFamilies: ["f0", "formant", "syllabic"],
    cues: philloFixtureCueContributions, fixtureIndex: index
  })),
  vocalActivityIntervals: philloAuditInput.vocalAndSectionPageData.vocalActivityIntervals.map((interval, index) => ({
    ...interval, cueContributions: philloFixtureCueContributions,
    ruleFired: "FIXTURE_VITERBI_TWO_CUE_FAMILIES_" + (index + 1)
  })),
  inferredSections: philloAuditInput.vocalAndSectionPageData.inferredSections.map((section, index) => ({
    ...section,
    label: "Section " + (index + 1),
    displayLabel: "Section " + (index + 1),
    role: "Section",
    clusterId: null,
    similarityScore: null,
    abstained: true,
    ruleFired: "FIXTURE_WEAK_ROLE_ABSTENTION_" + (index + 1),
    confidence: 0.25,
    status: "ABSTAINED",
    reason: "Fixture role score is below the 0.70 semantic-role threshold; retain the measured boundary and withhold the musical role."
  })),
  detectedTransitions: philloAuditInput.vocalAndSectionPageData.detectedTransitions.map((transition, index) => ({
    ...transition,
    fromLabel: "Section " + (index + 1),
    toLabel: "Section " + (index + 2),
    ruleFired: "FIXTURE_TRANSITION_RULE_" + (index + 1),
    evidenceRef: "fixture:phillo:transition:" + (index + 1), confidence: 0.62, status: "PROVISIONAL"
  }))
};
