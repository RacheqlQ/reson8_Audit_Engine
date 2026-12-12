export const philloAuditInput = {
  "auditId": "45cdc1e9-547f-40e4-a5da-d7a357d71523",
  "testFixture": true,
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
      "energyOverTime": [{"value":-23.71,"timeSeconds":0.0853},{"value":-23.38,"timeSeconds":0.256},{"value":-21.6,"timeSeconds":0.4267},{"value":-20.27,"timeSeconds":0.5973},{"value":-28.79,"timeSeconds":0.768},{"value":-29.31,"timeSeconds":0.9387},{"value":-26.51,"timeSeconds":1.1947},{"value":-30.07,"timeSeconds":1.3653},{"value":-26.17,"timeSeconds":1.536},{"value":-18.58,"timeSeconds":1.7067},{"value":-20.33,"timeSeconds":1.8773},{"value":-22.73,"timeSeconds":2.1333},{"value":-24.09,"timeSeconds":2.304},{"value":-22.43,"timeSeconds":2.4747},{"value":-23.67,"timeSeconds":2.6453},{"value":-21.94,"timeSeconds":2.816},{"value":-17.21,"timeSeconds":3.072},{"value":-22.97,"timeSeconds":3.2427},{"value":-24.19,"timeSeconds":3.4133},{"value":-25.65,"timeSeconds":3.584},{"value":-27.99,"timeSeconds":3.7547},{"value":-22.98,"timeSeconds":4.0107},{"value":-24.95,"timeSeconds":4.1813},{"value":-18.53,"timeSeconds":4.352},{"value":-19.27,"timeSeconds":4.5227},{"value":-23.95,"timeSeconds":4.6933},{"value":-14,"timeSeconds":4.9493},{"value":-14.95,"timeSeconds":5.12},{"value":-17.06,"timeSeconds":5.2907},{"value":-21.43,"timeSeconds":5.4613},{"value":-27.48,"timeSeconds":5.632},{"value":-27.08,"timeSeconds":5.888},{"value":-26.75,"timeSeconds":6.0587},{"value":-31.05,"timeSeconds":6.2293},{"value":-23.44,"timeSeconds":6.4},{"value":-17.19,"timeSeconds":6.5707},{"value":-25.17,"timeSeconds":6.8267},{"value":-23.6,"timeSeconds":6.9973},{"value":-21.81,"timeSeconds":7.168},{"value":-24.28,"timeSeconds":7.3387},{"value":-21.63,"timeSeconds":7.5093},{"value":-14.7,"timeSeconds":7.7653},{"value":-22,"timeSeconds":7.936},{"value":-16.82,"timeSeconds":8.1067},{"value":-25.86,"timeSeconds":8.2773},{"value":-17.73,"timeSeconds":8.448},{"value":-19.37,"timeSeconds":8.704},{"value":-26.17,"timeSeconds":8.8747},{"value":-26.17,"timeSeconds":9.0453},{"value":-17.67,"timeSeconds":9.216},{"value":-19.08,"timeSeconds":9.3867},{"value":-20.96,"timeSeconds":9.6427},{"value":-22.43,"timeSeconds":9.8133},{"value":-20.78,"timeSeconds":9.984},{"value":-19.86,"timeSeconds":10.1547},{"value":-25.33,"timeSeconds":10.3253},{"value":-25.31,"timeSeconds":10.5813},{"value":-21.99,"timeSeconds":10.752},{"value":-22.42,"timeSeconds":10.9227},{"value":-24.4,"timeSeconds":11.0933},{"value":-22.67,"timeSeconds":11.264},{"value":-22.97,"timeSeconds":11.52},{"value":-22.57,"timeSeconds":11.6907},{"value":-26.91,"timeSeconds":11.8613},{"value":-19.31,"timeSeconds":12.032},{"value":-21.67,"timeSeconds":12.2027},{"value":-21.71,"timeSeconds":12.4587},{"value":-15.85,"timeSeconds":12.6293},{"value":-22.13,"timeSeconds":12.8},{"value":-22.24,"timeSeconds":12.9707},{"value":-20.82,"timeSeconds":13.1413},{"value":-21.11,"timeSeconds":13.3973},{"value":-18.72,"timeSeconds":13.568},{"value":-21.97,"timeSeconds":13.7387},{"value":-16.32,"timeSeconds":13.9093},{"value":-18.51,"timeSeconds":14.08},{"value":-22.38,"timeSeconds":14.336},{"value":-22.94,"timeSeconds":14.5067},{"value":-22.01,"timeSeconds":14.6773},{"value":-20.7,"timeSeconds":14.848},{"value":-19.97,"timeSeconds":15.0187},{"value":-26.09,"timeSeconds":15.1893},{"value":-27.01,"timeSeconds":15.4453},{"value":-26.53,"timeSeconds":15.616},{"value":-30.41,"timeSeconds":15.7867},{"value":-27.98,"timeSeconds":15.9573},{"value":-17.23,"timeSeconds":16.128},{"value":-30.9,"timeSeconds":16.384},{"value":-23.31,"timeSeconds":16.5547},{"value":-22.82,"timeSeconds":16.7253},{"value":-24.62,"timeSeconds":16.896},{"value":-29.54,"timeSeconds":17.0667},{"value":-17.61,"timeSeconds":17.3227},{"value":-19.13,"timeSeconds":17.4933},{"value":-27.83,"timeSeconds":17.664},{"value":-23.84,"timeSeconds":17.8347},{"value":-23.47,"timeSeconds":18.0053},{"value":-19.2,"timeSeconds":18.2613},{"value":-22.11,"timeSeconds":18.432},{"value":-21.87,"timeSeconds":18.6027},{"value":-17.55,"timeSeconds":18.7733},{"value":-19.22,"timeSeconds":18.944},{"value":-11.93,"timeSeconds":19.2},{"value":-15.99,"timeSeconds":19.3707},{"value":-15.18,"timeSeconds":19.5413},{"value":-14.4,"timeSeconds":19.712},{"value":-17.88,"timeSeconds":19.8827},{"value":-24.4,"timeSeconds":20.1387},{"value":-19.29,"timeSeconds":20.3093},{"value":-16.32,"timeSeconds":20.48},{"value":-16.49,"timeSeconds":20.6507},{"value":-17.79,"timeSeconds":20.8213},{"value":-17.22,"timeSeconds":21.0773},{"value":-17.74,"timeSeconds":21.248},{"value":-14.13,"timeSeconds":21.4187},{"value":-15.68,"timeSeconds":21.5893},{"value":-27.15,"timeSeconds":21.76},{"value":-21.61,"timeSeconds":22.016},{"value":-14.16,"timeSeconds":22.1867},{"value":-16.87,"timeSeconds":22.3573},{"value":-16.15,"timeSeconds":22.528},{"value":-18.44,"timeSeconds":22.6987},{"value":-24.92,"timeSeconds":22.9547},{"value":-17.23,"timeSeconds":23.1253},{"value":-17.04,"timeSeconds":23.296},{"value":-14.87,"timeSeconds":23.4667},{"value":-15.56,"timeSeconds":23.6373},{"value":-16.14,"timeSeconds":23.8933},{"value":-19.73,"timeSeconds":24.064},{"value":-20.82,"timeSeconds":24.2347},{"value":-17.45,"timeSeconds":24.4053},{"value":-16.18,"timeSeconds":24.576},{"value":-17.9,"timeSeconds":24.832},{"value":-19.36,"timeSeconds":25.0027},{"value":-23.2,"timeSeconds":25.1733},{"value":-26.2,"timeSeconds":25.344},{"value":-20.46,"timeSeconds":25.5147},{"value":-15.76,"timeSeconds":25.7707},{"value":-18.67,"timeSeconds":25.9413},{"value":-18.1,"timeSeconds":26.112},{"value":-17.51,"timeSeconds":26.2827},{"value":-20.04,"timeSeconds":26.4533},{"value":-19.75,"timeSeconds":26.7093},{"value":-15.53,"timeSeconds":26.88},{"value":-13.19,"timeSeconds":27.0507},{"value":-16.59,"timeSeconds":27.2213},{"value":-18.4,"timeSeconds":27.392},{"value":-19.05,"timeSeconds":27.648},{"value":-19.86,"timeSeconds":27.8187},{"value":-19.84,"timeSeconds":27.9893},{"value":-26.21,"timeSeconds":28.16},{"value":-18.99,"timeSeconds":28.3307},{"value":-21.8,"timeSeconds":28.5867},{"value":-14.49,"timeSeconds":28.7573},{"value":-13.17,"timeSeconds":28.928},{"value":-16.78,"timeSeconds":29.0987},{"value":-15.72,"timeSeconds":29.2693},{"value":-19.84,"timeSeconds":29.5253},{"value":-21.62,"timeSeconds":29.696},{"value":-24.41,"timeSeconds":29.8667},{"value":-17.15,"timeSeconds":30.0373},{"value":-19.01,"timeSeconds":30.208},{"value":-17.86,"timeSeconds":30.3787},{"value":-15.49,"timeSeconds":30.6347},{"value":-20.02,"timeSeconds":30.8053},{"value":-17.08,"timeSeconds":30.976},{"value":-16.31,"timeSeconds":31.1467},{"value":-23.2,"timeSeconds":31.3173},{"value":-19.21,"timeSeconds":31.5733},{"value":-15.98,"timeSeconds":31.744},{"value":-17.31,"timeSeconds":31.9147},{"value":-17.97,"timeSeconds":32.0853},{"value":-16.36,"timeSeconds":32.256},{"value":-24.84,"timeSeconds":32.512},{"value":-16.84,"timeSeconds":32.6827},{"value":-19.72,"timeSeconds":32.8533},{"value":-16.35,"timeSeconds":33.024},{"value":-16.7,"timeSeconds":33.1947},{"value":-18.41,"timeSeconds":33.4507},{"value":-16.97,"timeSeconds":33.6213},{"value":-16.92,"timeSeconds":33.792},{"value":-15.75,"timeSeconds":33.9627},{"value":-19.39,"timeSeconds":34.1333},{"value":-23.03,"timeSeconds":34.3893},{"value":-18.83,"timeSeconds":34.56},{"value":-18.64,"timeSeconds":34.7307},{"value":-16.5,"timeSeconds":34.9013},{"value":-17.79,"timeSeconds":35.072},{"value":-16.55,"timeSeconds":35.328},{"value":-15.73,"timeSeconds":35.4987},{"value":-17.06,"timeSeconds":35.6693},{"value":-20.97,"timeSeconds":35.84},{"value":-21.68,"timeSeconds":36.0107},{"value":-16.37,"timeSeconds":36.2667},{"value":-17.79,"timeSeconds":36.4373},{"value":-14.55,"timeSeconds":36.608},{"value":-18,"timeSeconds":36.7787},{"value":-18.21,"timeSeconds":36.9493},{"value":-21.38,"timeSeconds":37.2053},{"value":-16.87,"timeSeconds":37.376},{"value":-16.73,"timeSeconds":37.5467},{"value":-19.71,"timeSeconds":37.7173},{"value":-17.62,"timeSeconds":37.888},{"value":-18.75,"timeSeconds":38.144},{"value":-18.66,"timeSeconds":38.3147},{"value":-11.72,"timeSeconds":38.4853},{"value":-16.19,"timeSeconds":38.656},{"value":-11.03,"timeSeconds":38.8267},{"value":-10.3,"timeSeconds":39.0827},{"value":-12.12,"timeSeconds":39.2533},{"value":-9.03,"timeSeconds":39.424},{"value":-9.1,"timeSeconds":39.5947},{"value":-9.2,"timeSeconds":39.7653},{"value":-11.94,"timeSeconds":40.0213},{"value":-11.41,"timeSeconds":40.192},{"value":-28.32,"timeSeconds":40.3627},{"value":-19.63,"timeSeconds":40.5333},{"value":-20.51,"timeSeconds":40.704},{"value":-22.61,"timeSeconds":40.96},{"value":-18.03,"timeSeconds":41.1307},{"value":-9.28,"timeSeconds":41.3013},{"value":-15.21,"timeSeconds":41.472},{"value":-12.45,"timeSeconds":41.6427},{"value":-14.11,"timeSeconds":41.8987},{"value":-9.04,"timeSeconds":42.0693},{"value":-9.76,"timeSeconds":42.24},{"value":-12.31,"timeSeconds":42.4107},{"value":-11.37,"timeSeconds":42.5813},{"value":-17.01,"timeSeconds":42.8373},{"value":-19.88,"timeSeconds":43.008},{"value":-12.13,"timeSeconds":43.1787},{"value":-13.95,"timeSeconds":43.3493},{"value":-15.4,"timeSeconds":43.52},{"value":-8.84,"timeSeconds":43.776},{"value":-13.53,"timeSeconds":43.9467},{"value":-9.24,"timeSeconds":44.1173},{"value":-9.27,"timeSeconds":44.288},{"value":-9.11,"timeSeconds":44.4587},{"value":-9.5,"timeSeconds":44.6293},{"value":-9.5,"timeSeconds":44.8853},{"value":-16.4,"timeSeconds":45.056},{"value":-19.95,"timeSeconds":45.2267},{"value":-18.38,"timeSeconds":45.3973},{"value":-17.64,"timeSeconds":45.568},{"value":-21.9,"timeSeconds":45.824},{"value":-13.17,"timeSeconds":45.9947},{"value":-10.31,"timeSeconds":46.1653},{"value":-20.11,"timeSeconds":46.336},{"value":-9.87,"timeSeconds":46.5067},{"value":-11.3,"timeSeconds":46.7627},{"value":-8.83,"timeSeconds":46.9333},{"value":-12.48,"timeSeconds":47.104},{"value":-9.71,"timeSeconds":47.2747},{"value":-15.55,"timeSeconds":47.4453},{"value":-19,"timeSeconds":47.7013},{"value":-18.58,"timeSeconds":47.872},{"value":-12.31,"timeSeconds":48.0427},{"value":-15.05,"timeSeconds":48.2133},{"value":-12.62,"timeSeconds":48.384},{"value":-10.08,"timeSeconds":48.64},{"value":-14.07,"timeSeconds":48.8107},{"value":-8.49,"timeSeconds":48.9813},{"value":-9.02,"timeSeconds":49.152},{"value":-9.27,"timeSeconds":49.3227},{"value":-14.63,"timeSeconds":49.5787},{"value":-10.1,"timeSeconds":49.7493},{"value":-21.38,"timeSeconds":49.92},{"value":-19.45,"timeSeconds":50.0907},{"value":-25.41,"timeSeconds":50.2613},{"value":-16.58,"timeSeconds":50.5173},{"value":-19.13,"timeSeconds":50.688},{"value":-10.71,"timeSeconds":50.8587},{"value":-12.83,"timeSeconds":51.0293},{"value":-15.87,"timeSeconds":51.2},{"value":-13.4,"timeSeconds":51.456},{"value":-9.2,"timeSeconds":51.6267},{"value":-9.04,"timeSeconds":51.7973},{"value":-14.09,"timeSeconds":51.968},{"value":-9.8,"timeSeconds":52.1387},{"value":-16.17,"timeSeconds":52.3947},{"value":-19.2,"timeSeconds":52.5653},{"value":-13.75,"timeSeconds":52.736},{"value":-11.44,"timeSeconds":52.9067},{"value":-15.28,"timeSeconds":53.0773},{"value":-8.52,"timeSeconds":53.3333},{"value":-11.34,"timeSeconds":53.504},{"value":-10.97,"timeSeconds":53.6747},{"value":-9.2,"timeSeconds":53.8453},{"value":-9.04,"timeSeconds":54.016},{"value":-11.15,"timeSeconds":54.272},{"value":-11,"timeSeconds":54.4427},{"value":-12.26,"timeSeconds":54.6133},{"value":-25.16,"timeSeconds":54.784},{"value":-21.51,"timeSeconds":54.9547},{"value":-18.05,"timeSeconds":55.2107},{"value":-21.87,"timeSeconds":55.3813},{"value":-18.77,"timeSeconds":55.552},{"value":-9.52,"timeSeconds":55.7227},{"value":-18.02,"timeSeconds":55.8933},{"value":-9.24,"timeSeconds":56.1493},{"value":-13.62,"timeSeconds":56.32},{"value":-8.78,"timeSeconds":56.4907},{"value":-10.25,"timeSeconds":56.6613},{"value":-10.98,"timeSeconds":56.832},{"value":-17.31,"timeSeconds":57.088},{"value":-16.03,"timeSeconds":57.2587},{"value":-17.74,"timeSeconds":57.4293},{"value":-17.02,"timeSeconds":57.6},{"value":-15.87,"timeSeconds":57.7707},{"value":-10.46,"timeSeconds":58.0267},{"value":-9.2,"timeSeconds":58.1973},{"value":-15.42,"timeSeconds":58.368},{"value":-8.72,"timeSeconds":58.5387},{"value":-9.36,"timeSeconds":58.7093},{"value":-9.07,"timeSeconds":58.9653},{"value":-14.25,"timeSeconds":59.136},{"value":-9.18,"timeSeconds":59.3067},{"value":-16.37,"timeSeconds":59.4773},{"value":-16.32,"timeSeconds":59.648},{"value":-18.65,"timeSeconds":59.8187},{"value":-19.57,"timeSeconds":60.0747},{"value":-20.77,"timeSeconds":60.2453},{"value":-12.19,"timeSeconds":60.416},{"value":-11.43,"timeSeconds":60.5867},{"value":-20.82,"timeSeconds":60.7573},{"value":-11.18,"timeSeconds":61.0133},{"value":-10.36,"timeSeconds":61.184},{"value":-8.71,"timeSeconds":61.3547},{"value":-12.88,"timeSeconds":61.5253},{"value":-9.59,"timeSeconds":61.696},{"value":-15.34,"timeSeconds":61.952},{"value":-13.63,"timeSeconds":62.1227},{"value":-16.56,"timeSeconds":62.2933},{"value":-11.53,"timeSeconds":62.464},{"value":-12.67,"timeSeconds":62.6347},{"value":-9.01,"timeSeconds":62.8907},{"value":-10.12,"timeSeconds":63.0613},{"value":-13.43,"timeSeconds":63.232},{"value":-8.7,"timeSeconds":63.4027},{"value":-9.05,"timeSeconds":63.5733},{"value":-9.51,"timeSeconds":63.8293},{"value":-13.14,"timeSeconds":64},{"value":-10.8,"timeSeconds":64.1707},{"value":-18.1,"timeSeconds":64.3413},{"value":-17.9,"timeSeconds":64.512},{"value":-17.57,"timeSeconds":64.768},{"value":-22.92,"timeSeconds":64.9387},{"value":-24.15,"timeSeconds":65.1093},{"value":-9.96,"timeSeconds":65.28},{"value":-14.12,"timeSeconds":65.4507},{"value":-9.74,"timeSeconds":65.7067},{"value":-15.09,"timeSeconds":65.8773},{"value":-8.84,"timeSeconds":66.048},{"value":-9.4,"timeSeconds":66.2187},{"value":-12.73,"timeSeconds":66.3893},{"value":-13.74,"timeSeconds":66.6453},{"value":-13.9,"timeSeconds":66.816},{"value":-14.88,"timeSeconds":66.9867},{"value":-17.61,"timeSeconds":67.1573},{"value":-16.71,"timeSeconds":67.328},{"value":-11.19,"timeSeconds":67.584},{"value":-8.88,"timeSeconds":67.7547},{"value":-12.62,"timeSeconds":67.9253},{"value":-9.9,"timeSeconds":68.096},{"value":-9.14,"timeSeconds":68.2667},{"value":-9.2,"timeSeconds":68.5227},{"value":-11.88,"timeSeconds":68.6933},{"value":-9.99,"timeSeconds":68.864},{"value":-13.63,"timeSeconds":69.0347},{"value":-18.46,"timeSeconds":69.2053},{"value":-17.92,"timeSeconds":69.4613},{"value":-15.74,"timeSeconds":69.632},{"value":-18,"timeSeconds":69.8027},{"value":-14.53,"timeSeconds":69.9733},{"value":-10.14,"timeSeconds":70.144},{"value":-15.37,"timeSeconds":70.4},{"value":-9.83,"timeSeconds":70.5707},{"value":-12.09,"timeSeconds":70.7413},{"value":-8.99,"timeSeconds":70.912},{"value":-11.61,"timeSeconds":71.0827},{"value":-10.28,"timeSeconds":71.3387},{"value":-15.82,"timeSeconds":71.5093},{"value":-14.65,"timeSeconds":71.68},{"value":-16.43,"timeSeconds":71.8507},{"value":-11.31,"timeSeconds":72.0213},{"value":-12.18,"timeSeconds":72.2773},{"value":-9.45,"timeSeconds":72.448},{"value":-9.61,"timeSeconds":72.6187},{"value":-15.92,"timeSeconds":72.7893},{"value":-8.66,"timeSeconds":72.96},{"value":-9.06,"timeSeconds":73.216},{"value":-9.03,"timeSeconds":73.3867},{"value":-15.89,"timeSeconds":73.5573},{"value":-9.46,"timeSeconds":73.728},{"value":-16.39,"timeSeconds":73.8987},{"value":-17.9,"timeSeconds":74.0693},{"value":-17.49,"timeSeconds":74.3253},{"value":-21.51,"timeSeconds":74.496},{"value":-22.75,"timeSeconds":74.6667},{"value":-11.52,"timeSeconds":74.8373},{"value":-11.93,"timeSeconds":75.008},{"value":-11.44,"timeSeconds":75.264},{"value":-12.35,"timeSeconds":75.4347},{"value":-9.84,"timeSeconds":75.6053},{"value":-8.9,"timeSeconds":75.776},{"value":-14.29,"timeSeconds":75.9467},{"value":-12.63,"timeSeconds":76.2027},{"value":-16.7,"timeSeconds":76.3733},{"value":-18.2,"timeSeconds":76.544},{"value":-16.45,"timeSeconds":76.7147},{"value":-13.2,"timeSeconds":76.8853},{"value":-16.63,"timeSeconds":77.1413},{"value":-18.77,"timeSeconds":77.312},{"value":-17.57,"timeSeconds":77.4827},{"value":-19.1,"timeSeconds":77.6533},{"value":-21.33,"timeSeconds":77.824},{"value":-19.95,"timeSeconds":78.08},{"value":-23.74,"timeSeconds":78.2507},{"value":-20.55,"timeSeconds":78.4213},{"value":-17.24,"timeSeconds":78.592},{"value":-28.6,"timeSeconds":78.7627},{"value":-21.61,"timeSeconds":79.0187},{"value":-17.9,"timeSeconds":79.1893},{"value":-21.21,"timeSeconds":79.36},{"value":-19.14,"timeSeconds":79.5307},{"value":-15.33,"timeSeconds":79.7013},{"value":-24.09,"timeSeconds":79.9573},{"value":-19.61,"timeSeconds":80.128},{"value":-19.23,"timeSeconds":80.2987},{"value":-17.08,"timeSeconds":80.4693},{"value":-17.75,"timeSeconds":80.64},{"value":-16.27,"timeSeconds":80.896},{"value":-18.07,"timeSeconds":81.0667},{"value":-17.09,"timeSeconds":81.2373},{"value":-19.9,"timeSeconds":81.408},{"value":-17.44,"timeSeconds":81.5787},{"value":-20.89,"timeSeconds":81.8347},{"value":-17.97,"timeSeconds":82.0053},{"value":-16.95,"timeSeconds":82.176},{"value":-18.13,"timeSeconds":82.3467},{"value":-16.86,"timeSeconds":82.5173},{"value":-17.94,"timeSeconds":82.7733},{"value":-20.82,"timeSeconds":82.944},{"value":-20.46,"timeSeconds":83.1147},{"value":-17.57,"timeSeconds":83.2853},{"value":-18.38,"timeSeconds":83.456},{"value":-21.16,"timeSeconds":83.712},{"value":-21,"timeSeconds":83.8827},{"value":-19.09,"timeSeconds":84.0533},{"value":-19.93,"timeSeconds":84.224},{"value":-17.23,"timeSeconds":84.3947},{"value":-13.63,"timeSeconds":84.6507},{"value":-17.93,"timeSeconds":84.8213},{"value":-20.07,"timeSeconds":84.992},{"value":-16.48,"timeSeconds":85.1627},{"value":-16.15,"timeSeconds":85.3333},{"value":-15.48,"timeSeconds":85.5893},{"value":-16.73,"timeSeconds":85.76},{"value":-17.58,"timeSeconds":85.9307},{"value":-20.04,"timeSeconds":86.1013},{"value":-20.11,"timeSeconds":86.272},{"value":-13.91,"timeSeconds":86.528},{"value":-16.5,"timeSeconds":86.6987},{"value":-16.55,"timeSeconds":86.8693},{"value":-16.83,"timeSeconds":87.04},{"value":-20.77,"timeSeconds":87.2107},{"value":-19.62,"timeSeconds":87.4667},{"value":-17.02,"timeSeconds":87.6373},{"value":-20.92,"timeSeconds":87.808},{"value":-23.74,"timeSeconds":87.9787},{"value":-17.23,"timeSeconds":88.1493},{"value":-24.06,"timeSeconds":88.4053},{"value":-20.6,"timeSeconds":88.576},{"value":-19.12,"timeSeconds":88.7467},{"value":-21.01,"timeSeconds":88.9173},{"value":-19.68,"timeSeconds":89.088},{"value":-20.88,"timeSeconds":89.2587},{"value":-19.65,"timeSeconds":89.5147},{"value":-19.09,"timeSeconds":89.6853},{"value":-23.61,"timeSeconds":89.856},{"value":-17.97,"timeSeconds":90.0267},{"value":-20.21,"timeSeconds":90.1973},{"value":-17.75,"timeSeconds":90.4533},{"value":-16.72,"timeSeconds":90.624},{"value":-16.26,"timeSeconds":90.7947},{"value":-19.43,"timeSeconds":90.9653},{"value":-17.86,"timeSeconds":91.136},{"value":-22.28,"timeSeconds":91.392},{"value":-20.51,"timeSeconds":91.5627},{"value":-18.74,"timeSeconds":91.7333},{"value":-17.69,"timeSeconds":91.904},{"value":-17.56,"timeSeconds":92.0747},{"value":-19.98,"timeSeconds":92.3307},{"value":-18.42,"timeSeconds":92.5013},{"value":-19.29,"timeSeconds":92.672},{"value":-20.27,"timeSeconds":92.8427},{"value":-16.8,"timeSeconds":93.0133},{"value":-20.46,"timeSeconds":93.2693},{"value":-23.86,"timeSeconds":93.44},{"value":-19.92,"timeSeconds":93.6107},{"value":-19.76,"timeSeconds":93.7813},{"value":-22.73,"timeSeconds":93.952},{"value":-14.67,"timeSeconds":94.208},{"value":-22.94,"timeSeconds":94.3787},{"value":-20.45,"timeSeconds":94.5493},{"value":-19.83,"timeSeconds":94.72},{"value":-17.72,"timeSeconds":94.8907},{"value":-16.85,"timeSeconds":95.1467},{"value":-19.85,"timeSeconds":95.3173},{"value":-18.27,"timeSeconds":95.488},{"value":-18.52,"timeSeconds":95.6587},{"value":-22.36,"timeSeconds":95.8293},{"value":-13.79,"timeSeconds":96.0853},{"value":-17.96,"timeSeconds":96.256},{"value":-11.13,"timeSeconds":96.4267},{"value":-8.9,"timeSeconds":96.5973},{"value":-14.22,"timeSeconds":96.768},{"value":-9.12,"timeSeconds":97.024},{"value":-9.12,"timeSeconds":97.1947},{"value":-9.21,"timeSeconds":97.3653},{"value":-13.59,"timeSeconds":97.536},{"value":-9.21,"timeSeconds":97.7067},{"value":-20.46,"timeSeconds":97.9627},{"value":-19.12,"timeSeconds":98.1333},{"value":-21.61,"timeSeconds":98.304},{"value":-21.07,"timeSeconds":98.4747},{"value":-21.51,"timeSeconds":98.6453},{"value":-9.37,"timeSeconds":98.9013},{"value":-15.21,"timeSeconds":99.072},{"value":-12.29,"timeSeconds":99.2427},{"value":-11.31,"timeSeconds":99.4133},{"value":-10.54,"timeSeconds":99.584},{"value":-9.78,"timeSeconds":99.84},{"value":-12.28,"timeSeconds":100.0107},{"value":-11.82,"timeSeconds":100.1813},{"value":-15.81,"timeSeconds":100.352},{"value":-16.06,"timeSeconds":100.5227},{"value":-12.54,"timeSeconds":100.7787},{"value":-14.3,"timeSeconds":100.9493},{"value":-14.7,"timeSeconds":101.12},{"value":-8.92,"timeSeconds":101.2907},{"value":-10.11,"timeSeconds":101.4613},{"value":-9.34,"timeSeconds":101.7173},{"value":-9.3,"timeSeconds":101.888},{"value":-9.08,"timeSeconds":102.0587},{"value":-9.45,"timeSeconds":102.2293},{"value":-12.67,"timeSeconds":102.4},{"value":-15.35,"timeSeconds":102.656},{"value":-20.46,"timeSeconds":102.8267},{"value":-20.94,"timeSeconds":102.9973},{"value":-19.81,"timeSeconds":103.168},{"value":-25.41,"timeSeconds":103.3387},{"value":-19.45,"timeSeconds":103.5093},{"value":-10.27,"timeSeconds":103.7653},{"value":-21.59,"timeSeconds":103.936},{"value":-9.93,"timeSeconds":104.1067},{"value":-14.74,"timeSeconds":104.2773},{"value":-9.01,"timeSeconds":104.448},{"value":-12,"timeSeconds":104.704},{"value":-9.76,"timeSeconds":104.8747},{"value":-14.02,"timeSeconds":105.0453},{"value":-16.08,"timeSeconds":105.216},{"value":-17.91,"timeSeconds":105.3867},{"value":-13.17,"timeSeconds":105.6427},{"value":-16.1,"timeSeconds":105.8133},{"value":-12.8,"timeSeconds":105.984},{"value":-8.71,"timeSeconds":106.1547},{"value":-12.4,"timeSeconds":106.3253},{"value":-8.79,"timeSeconds":106.5813},{"value":-9.19,"timeSeconds":106.752},{"value":-9.27,"timeSeconds":106.9227},{"value":-11.49,"timeSeconds":107.0933},{"value":-9.89,"timeSeconds":107.264},{"value":-19.53,"timeSeconds":107.52},{"value":-19.6,"timeSeconds":107.6907},{"value":-21.63,"timeSeconds":107.8613},{"value":-17.47,"timeSeconds":108.032},{"value":-21.51,"timeSeconds":108.2027},{"value":-10.63,"timeSeconds":108.4587},{"value":-12.83,"timeSeconds":108.6293},{"value":-16.1,"timeSeconds":108.8},{"value":-9.91,"timeSeconds":108.9707},{"value":-12.47,"timeSeconds":109.1413},{"value":-9.15,"timeSeconds":109.3973},{"value":-13.7,"timeSeconds":109.568},{"value":-9.79,"timeSeconds":109.7387},{"value":-14.66,"timeSeconds":109.9093},{"value":-16.46,"timeSeconds":110.08},{"value":-13.25,"timeSeconds":110.336},{"value":-13.13,"timeSeconds":110.5067},{"value":-14.82,"timeSeconds":110.6773},{"value":-9.99,"timeSeconds":110.848},{"value":-9.16,"timeSeconds":111.0187},{"value":-10.62,"timeSeconds":111.2747},{"value":-8.96,"timeSeconds":111.4453},{"value":-9.14,"timeSeconds":111.616},{"value":-9.08,"timeSeconds":111.7867},{"value":-15.4,"timeSeconds":111.9573},{"value":-12.22,"timeSeconds":112.2133},{"value":-21.36,"timeSeconds":112.384},{"value":-17.62,"timeSeconds":112.5547},{"value":-17.2,"timeSeconds":112.7253},{"value":-19.99,"timeSeconds":112.896},{"value":-17.31,"timeSeconds":113.152},{"value":-9.39,"timeSeconds":113.3227},{"value":-17.38,"timeSeconds":113.4933},{"value":-11.21,"timeSeconds":113.664},{"value":-12.26,"timeSeconds":113.8347},{"value":-9,"timeSeconds":114.0907},{"value":-10.55,"timeSeconds":114.2613},{"value":-11.09,"timeSeconds":114.432},{"value":-12.46,"timeSeconds":114.6027},{"value":-17.31,"timeSeconds":114.7733},{"value":-21.34,"timeSeconds":115.0293},{"value":-12.47,"timeSeconds":115.2},{"value":-12.18,"timeSeconds":115.3707},{"value":-16.36,"timeSeconds":115.5413},{"value":-8.6,"timeSeconds":115.712},{"value":-14.63,"timeSeconds":115.968},{"value":-8.86,"timeSeconds":116.1387},{"value":-9.33,"timeSeconds":116.3093},{"value":-8.89,"timeSeconds":116.48},{"value":-10.25,"timeSeconds":116.6507},{"value":-9.24,"timeSeconds":116.9067},{"value":-17.93,"timeSeconds":117.0773},{"value":-20.91,"timeSeconds":117.248},{"value":-23.12,"timeSeconds":117.4187},{"value":-16.52,"timeSeconds":117.5893},{"value":-18.11,"timeSeconds":117.8453},{"value":-11.76,"timeSeconds":118.016},{"value":-10.77,"timeSeconds":118.1867},{"value":-19.34,"timeSeconds":118.3573},{"value":-9.15,"timeSeconds":118.528},{"value":-13.75,"timeSeconds":118.6987},{"value":-8.88,"timeSeconds":118.9547},{"value":-13.58,"timeSeconds":119.1253},{"value":-9.33,"timeSeconds":119.296},{"value":-16.64,"timeSeconds":119.4667},{"value":-16.74,"timeSeconds":119.6373},{"value":-14.65,"timeSeconds":119.8933},{"value":-11.88,"timeSeconds":120.064},{"value":-14.45,"timeSeconds":120.2347},{"value":-11.79,"timeSeconds":120.4053},{"value":-8.76,"timeSeconds":120.576},{"value":-13.01,"timeSeconds":120.832},{"value":-8.62,"timeSeconds":121.0027},{"value":-9.16,"timeSeconds":121.1733},{"value":-9.25,"timeSeconds":121.344},{"value":-13.23,"timeSeconds":121.5147},{"value":-10.53,"timeSeconds":121.7707},{"value":-19.41,"timeSeconds":121.9413},{"value":-16.31,"timeSeconds":122.112},{"value":-16.96,"timeSeconds":122.2827},{"value":-14.57,"timeSeconds":122.4533},{"value":-19.28,"timeSeconds":122.7093},{"value":-10.02,"timeSeconds":122.88},{"value":-12.7,"timeSeconds":123.0507},{"value":-13.56,"timeSeconds":123.2213},{"value":-10.52,"timeSeconds":123.392},{"value":-8.85,"timeSeconds":123.648},{"value":-9.3,"timeSeconds":123.8187},{"value":-13.18,"timeSeconds":123.9893},{"value":-10.48,"timeSeconds":124.16},{"value":-17.09,"timeSeconds":124.3307},{"value":-19.26,"timeSeconds":124.5867},{"value":-13.96,"timeSeconds":124.7573},{"value":-12.43,"timeSeconds":124.928},{"value":-15.82,"timeSeconds":125.0987},{"value":-9.66,"timeSeconds":125.2693},{"value":-12.23,"timeSeconds":125.5253},{"value":-9.83,"timeSeconds":125.696},{"value":-9.1,"timeSeconds":125.8667},{"value":-9.21,"timeSeconds":126.0373},{"value":-9.11,"timeSeconds":126.208},{"value":-10.12,"timeSeconds":126.464},{"value":-13.13,"timeSeconds":126.6347},{"value":-21.4,"timeSeconds":126.8053},{"value":-21.11,"timeSeconds":126.976},{"value":-17.55,"timeSeconds":127.1467},{"value":-17.97,"timeSeconds":127.4027},{"value":-14.58,"timeSeconds":127.5733},{"value":-10,"timeSeconds":127.744},{"value":-19.76,"timeSeconds":127.9147},{"value":-10.58,"timeSeconds":128.0853},{"value":-12.27,"timeSeconds":128.3413},{"value":-9.07,"timeSeconds":128.512},{"value":-11.31,"timeSeconds":128.6827},{"value":-10.42,"timeSeconds":128.8533},{"value":-12.55,"timeSeconds":129.024},{"value":-16.04,"timeSeconds":129.28},{"value":-16.43,"timeSeconds":129.4507},{"value":-11.31,"timeSeconds":129.6213},{"value":-13.94,"timeSeconds":129.792},{"value":-13.57,"timeSeconds":129.9627},{"value":-9.03,"timeSeconds":130.2187},{"value":-15.28,"timeSeconds":130.3893},{"value":-8.53,"timeSeconds":130.56},{"value":-9.27,"timeSeconds":130.7307},{"value":-8.97,"timeSeconds":130.9013},{"value":-14.69,"timeSeconds":131.1573},{"value":-9.35,"timeSeconds":131.328},{"value":-16.66,"timeSeconds":131.4987},{"value":-18.32,"timeSeconds":131.6693},{"value":-20.98,"timeSeconds":131.84},{"value":-19.39,"timeSeconds":132.096},{"value":-21.3,"timeSeconds":132.2667},{"value":-11.67,"timeSeconds":132.4373},{"value":-11.77,"timeSeconds":132.608},{"value":-19.18,"timeSeconds":132.7787},{"value":-9.18,"timeSeconds":132.9493},{"value":-9.67,"timeSeconds":133.2053},{"value":-8.96,"timeSeconds":133.376},{"value":-14.22,"timeSeconds":133.5467},{"value":-9.3,"timeSeconds":133.7173},{"value":-17.43,"timeSeconds":133.888},{"value":-18.13,"timeSeconds":134.144},{"value":-16.81,"timeSeconds":134.3147},{"value":-11.04,"timeSeconds":134.4853},{"value":-15.52,"timeSeconds":134.656},{"value":-10.96,"timeSeconds":134.8267},{"value":-10.35,"timeSeconds":135.0827},{"value":-11.83,"timeSeconds":135.2533},{"value":-8.94,"timeSeconds":135.424},{"value":-9.17,"timeSeconds":135.5947},{"value":-9.08,"timeSeconds":135.7653},{"value":-11.78,"timeSeconds":136.0213},{"value":-11.4,"timeSeconds":136.192},{"value":-20.53,"timeSeconds":136.3627},{"value":-18.64,"timeSeconds":136.5333},{"value":-17.49,"timeSeconds":136.704},{"value":-19.23,"timeSeconds":136.96},{"value":-15.65,"timeSeconds":137.1307},{"value":-9.42,"timeSeconds":137.3013},{"value":-14.83,"timeSeconds":137.472},{"value":-12.36,"timeSeconds":137.6427},{"value":-13.4,"timeSeconds":137.8987},{"value":-8.96,"timeSeconds":138.0693},{"value":-9.8,"timeSeconds":138.24},{"value":-12.06,"timeSeconds":138.4107},{"value":-11.3,"timeSeconds":138.5813},{"value":-16.77,"timeSeconds":138.8373},{"value":-17.8,"timeSeconds":139.008},{"value":-11.5,"timeSeconds":139.1787},{"value":-13.07,"timeSeconds":139.3493},{"value":-14.56,"timeSeconds":139.52},{"value":-8.81,"timeSeconds":139.776},{"value":-13.41,"timeSeconds":139.9467},{"value":-9.28,"timeSeconds":140.1173},{"value":-9.15,"timeSeconds":140.288},{"value":-9.15,"timeSeconds":140.4587},{"value":-13.17,"timeSeconds":140.7147},{"value":-9.5,"timeSeconds":140.8853},{"value":-15.24,"timeSeconds":141.056},{"value":-17.2,"timeSeconds":141.2267},{"value":-17.06,"timeSeconds":141.3973},{"value":-15.55,"timeSeconds":141.6533},{"value":-18.93,"timeSeconds":141.824},{"value":-12.9,"timeSeconds":141.9947},{"value":-10.31,"timeSeconds":142.1653},{"value":-19.67,"timeSeconds":142.336},{"value":-10.68,"timeSeconds":142.592},{"value":-11.04,"timeSeconds":142.7627},{"value":-8.91,"timeSeconds":142.9333},{"value":-12.35,"timeSeconds":143.104},{"value":-9.77,"timeSeconds":143.2747},{"value":-17.17,"timeSeconds":143.5307},{"value":-18.58,"timeSeconds":143.7013},{"value":-17.15,"timeSeconds":143.872},{"value":-12.96,"timeSeconds":144.0427},{"value":-14.96,"timeSeconds":144.2133},{"value":-10.2,"timeSeconds":144.4693},{"value":-10.33,"timeSeconds":144.64},{"value":-13.87,"timeSeconds":144.8107},{"value":-8.82,"timeSeconds":144.9813},{"value":-9.22,"timeSeconds":145.152},{"value":-9.27,"timeSeconds":145.408},{"value":-14.45,"timeSeconds":145.5787},{"value":-10.06,"timeSeconds":145.7493},{"value":-18.62,"timeSeconds":145.92},{"value":-17.67,"timeSeconds":146.0907},{"value":-14.68,"timeSeconds":146.3467},{"value":-15.24,"timeSeconds":146.5173},{"value":-16.82,"timeSeconds":146.688},{"value":-10.57,"timeSeconds":146.8587},{"value":-12,"timeSeconds":147.0293},{"value":-10.34,"timeSeconds":147.2853},{"value":-13.29,"timeSeconds":147.456},{"value":-9.15,"timeSeconds":147.6267},{"value":-8.96,"timeSeconds":147.7973},{"value":-14.4,"timeSeconds":147.968},{"value":-9.95,"timeSeconds":148.1387},{"value":-15.78,"timeSeconds":148.3947},{"value":-19.29,"timeSeconds":148.5653},{"value":-12.48,"timeSeconds":148.736},{"value":-10.77,"timeSeconds":148.9067},{"value":-14.42,"timeSeconds":149.0773},{"value":-8.36,"timeSeconds":149.3333},{"value":-10.9,"timeSeconds":149.504},{"value":-11.57,"timeSeconds":149.6747},{"value":-9.46,"timeSeconds":149.8453},{"value":-9.3,"timeSeconds":150.016},{"value":-11.17,"timeSeconds":150.272},{"value":-10.96,"timeSeconds":150.4427},{"value":-12.14,"timeSeconds":150.6133},{"value":-21.46,"timeSeconds":150.784},{"value":-20.84,"timeSeconds":150.9547},{"value":-15.81,"timeSeconds":151.2107},{"value":-18.2,"timeSeconds":151.3813},{"value":-15.84,"timeSeconds":151.552},{"value":-9.59,"timeSeconds":151.7227},{"value":-17.2,"timeSeconds":151.8933},{"value":-9.25,"timeSeconds":152.1493},{"value":-13.17,"timeSeconds":152.32},{"value":-8.88,"timeSeconds":152.4907},{"value":-10.23,"timeSeconds":152.6613},{"value":-11.05,"timeSeconds":152.832},{"value":-16.93,"timeSeconds":153.088},{"value":-14.91,"timeSeconds":153.2587},{"value":-16.43,"timeSeconds":153.4293},{"value":-13.25,"timeSeconds":153.6},{"value":-13.21,"timeSeconds":153.7707},{"value":-9.87,"timeSeconds":154.0267},{"value":-9.4,"timeSeconds":154.1973},{"value":-15.25,"timeSeconds":154.368},{"value":-8.74,"timeSeconds":154.5387},{"value":-9.2,"timeSeconds":154.7093},{"value":-9.02,"timeSeconds":154.9653},{"value":-14.24,"timeSeconds":155.136},{"value":-9.42,"timeSeconds":155.3067},{"value":-14.62,"timeSeconds":155.4773},{"value":-15.44,"timeSeconds":155.648},{"value":-19.47,"timeSeconds":155.904},{"value":-18.75,"timeSeconds":156.0747},{"value":-19.04,"timeSeconds":156.2453},{"value":-11.99,"timeSeconds":156.416},{"value":-11.17,"timeSeconds":156.5867},{"value":-12.29,"timeSeconds":156.8427},{"value":-11.22,"timeSeconds":157.0133},{"value":-10.4,"timeSeconds":157.184},{"value":-8.6,"timeSeconds":157.3547},{"value":-12.46,"timeSeconds":157.5253},{"value":-11.31,"timeSeconds":157.7813},{"value":-14.86,"timeSeconds":157.952},{"value":-13.24,"timeSeconds":158.1227},{"value":-16.13,"timeSeconds":158.2933},{"value":-11.4,"timeSeconds":158.464},{"value":-12.01,"timeSeconds":158.72},{"value":-8.93,"timeSeconds":158.8907},{"value":-10.13,"timeSeconds":159.0613},{"value":-13.07,"timeSeconds":159.232},{"value":-8.92,"timeSeconds":159.4027},{"value":-8.85,"timeSeconds":159.6587},{"value":-9.63,"timeSeconds":159.8293},{"value":-12.95,"timeSeconds":160},{"value":-10.6,"timeSeconds":160.1707},{"value":-16.9,"timeSeconds":160.3413},{"value":-17.73,"timeSeconds":160.5973},{"value":-17.59,"timeSeconds":160.768},{"value":-19.39,"timeSeconds":160.9387},{"value":-23.44,"timeSeconds":161.1093},{"value":-10.06,"timeSeconds":161.28},{"value":-21.96,"timeSeconds":161.536},{"value":-9.8,"timeSeconds":161.7067},{"value":-14.86,"timeSeconds":161.8773},{"value":-8.88,"timeSeconds":162.048},{"value":-9.39,"timeSeconds":162.2187},{"value":-12.82,"timeSeconds":162.3893},{"value":-12.97,"timeSeconds":162.6453},{"value":-13.79,"timeSeconds":162.816},{"value":-14.36,"timeSeconds":162.9867},{"value":-14.19,"timeSeconds":163.1573},{"value":-12.3,"timeSeconds":163.328},{"value":-10.62,"timeSeconds":163.584},{"value":-9.02,"timeSeconds":163.7547},{"value":-12.73,"timeSeconds":163.9253},{"value":-9.99,"timeSeconds":164.096},{"value":-8.97,"timeSeconds":164.2667},{"value":-9.17,"timeSeconds":164.5227},{"value":-11.89,"timeSeconds":164.6933},{"value":-10.14,"timeSeconds":164.864},{"value":-13.12,"timeSeconds":165.0347},{"value":-16.24,"timeSeconds":165.2053},{"value":-15.5,"timeSeconds":165.4613},{"value":-14.67,"timeSeconds":165.632},{"value":-16.58,"timeSeconds":165.8027},{"value":-13.81,"timeSeconds":165.9733},{"value":-9.87,"timeSeconds":166.144},{"value":-14.98,"timeSeconds":166.4},{"value":-9.86,"timeSeconds":166.5707},{"value":-11.98,"timeSeconds":166.7413},{"value":-9.24,"timeSeconds":166.912},{"value":-11.88,"timeSeconds":167.0827},{"value":-10.02,"timeSeconds":167.3387},{"value":-15.11,"timeSeconds":167.5093},{"value":-14.13,"timeSeconds":167.68},{"value":-15.32,"timeSeconds":167.8507},{"value":-11.38,"timeSeconds":168.0213},{"value":-11.86,"timeSeconds":168.2773},{"value":-9.28,"timeSeconds":168.448},{"value":-9.38,"timeSeconds":168.6187},{"value":-15.45,"timeSeconds":168.7893},{"value":-8.48,"timeSeconds":168.96},{"value":-9.07,"timeSeconds":169.216},{"value":-8.99,"timeSeconds":169.3867},{"value":-15.44,"timeSeconds":169.5573},{"value":-9.28,"timeSeconds":169.728},{"value":-15.67,"timeSeconds":169.8987},{"value":-16.6,"timeSeconds":170.1547},{"value":-16.51,"timeSeconds":170.3253},{"value":-20.39,"timeSeconds":170.496},{"value":-23,"timeSeconds":170.6667},{"value":-11.57,"timeSeconds":170.8373},{"value":-18.49,"timeSeconds":171.0933},{"value":-11.39,"timeSeconds":171.264},{"value":-12.35,"timeSeconds":171.4347},{"value":-9.78,"timeSeconds":171.6053},{"value":-8.82,"timeSeconds":171.776},{"value":-11.11,"timeSeconds":172.032},{"value":-12.3,"timeSeconds":172.2027},{"value":-16.67,"timeSeconds":172.3733},{"value":-18.21,"timeSeconds":172.544},{"value":-19.6,"timeSeconds":172.7147},{"value":-21.9,"timeSeconds":172.9707},{"value":-19.8,"timeSeconds":173.1413},{"value":-8.52,"timeSeconds":173.312},{"value":-10.6,"timeSeconds":173.4827},{"value":-11.53,"timeSeconds":173.6533},{"value":-9.45,"timeSeconds":173.9093},{"value":-9.1,"timeSeconds":174.08},{"value":-10.1,"timeSeconds":174.2507},{"value":-11.83,"timeSeconds":174.4213},{"value":-11.47,"timeSeconds":174.592},{"value":-20.54,"timeSeconds":174.848},{"value":-23.04,"timeSeconds":175.0187},{"value":-18.49,"timeSeconds":175.1893},{"value":-19.68,"timeSeconds":175.36},{"value":-21.5,"timeSeconds":175.5307},{"value":-11.23,"timeSeconds":175.7867},{"value":-19.76,"timeSeconds":175.9573},{"value":-9.2,"timeSeconds":176.128},{"value":-14.58,"timeSeconds":176.2987},{"value":-8.95,"timeSeconds":176.4693},{"value":-13.75,"timeSeconds":176.7253},{"value":-9.07,"timeSeconds":176.896},{"value":-17.13,"timeSeconds":177.0667},{"value":-16.49,"timeSeconds":177.2373},{"value":-19.77,"timeSeconds":177.408},{"value":-12.49,"timeSeconds":177.5787},{"value":-14.88,"timeSeconds":177.8347},{"value":-11.84,"timeSeconds":178.0053},{"value":-8.86,"timeSeconds":178.176},{"value":-13.61,"timeSeconds":178.3467},{"value":-9.19,"timeSeconds":178.5173},{"value":-9.21,"timeSeconds":178.7733},{"value":-9.17,"timeSeconds":178.944},{"value":-13.1,"timeSeconds":179.1147},{"value":-9.5,"timeSeconds":179.2853},{"value":-16.75,"timeSeconds":179.456},{"value":-19.91,"timeSeconds":179.712},{"value":-22.54,"timeSeconds":179.8827},{"value":-21.48,"timeSeconds":180.0533},{"value":-24.89,"timeSeconds":180.224},{"value":-13.83,"timeSeconds":180.3947},{"value":-14.46,"timeSeconds":180.6507},{"value":-13.8,"timeSeconds":180.8213},{"value":-10.57,"timeSeconds":180.992},{"value":-11.36,"timeSeconds":181.1627},{"value":-8.88,"timeSeconds":181.3333},{"value":-13.5,"timeSeconds":181.5893},{"value":-10.5,"timeSeconds":181.76},{"value":-17.73,"timeSeconds":181.9307},{"value":-18.93,"timeSeconds":182.1013},{"value":-20.21,"timeSeconds":182.272},{"value":-19.58,"timeSeconds":182.528},{"value":-20.66,"timeSeconds":182.6987},{"value":-9.67,"timeSeconds":182.8693},{"value":-9.18,"timeSeconds":183.04},{"value":-14.83,"timeSeconds":183.2107},{"value":-9.27,"timeSeconds":183.4667},{"value":-9.19,"timeSeconds":183.6373},{"value":-9.16,"timeSeconds":183.808},{"value":-14.46,"timeSeconds":183.9787},{"value":-10.06,"timeSeconds":184.1493},{"value":-22.08,"timeSeconds":184.4053},{"value":-21.84,"timeSeconds":184.576},{"value":-17.95,"timeSeconds":184.7467},{"value":-18.08,"timeSeconds":184.9173},{"value":-19.44,"timeSeconds":185.088},{"value":-9.84,"timeSeconds":185.344},{"value":-16.66,"timeSeconds":185.5147},{"value":-10.42,"timeSeconds":185.6853},{"value":-13.45,"timeSeconds":185.856},{"value":-9.12,"timeSeconds":186.0267},{"value":-11.43,"timeSeconds":186.2827},{"value":-10.46,"timeSeconds":186.4533},{"value":-13.49,"timeSeconds":186.624},{"value":-15.85,"timeSeconds":186.7947},{"value":-18.65,"timeSeconds":186.9653},{"value":-11.08,"timeSeconds":187.2213},{"value":-12.07,"timeSeconds":187.392},{"value":-12.26,"timeSeconds":187.5627},{"value":-8.63,"timeSeconds":187.7333},{"value":-11.21,"timeSeconds":187.904},{"value":-8.51,"timeSeconds":188.16},{"value":-9.39,"timeSeconds":188.3307},{"value":-9.17,"timeSeconds":188.5013},{"value":-11.03,"timeSeconds":188.672},{"value":-11,"timeSeconds":188.8427},{"value":-20.25,"timeSeconds":189.0987},{"value":-21.06,"timeSeconds":189.2693},{"value":-24.17,"timeSeconds":189.44},{"value":-19.42,"timeSeconds":189.6107},{"value":-20.79,"timeSeconds":189.7813},{"value":-11.14,"timeSeconds":190.0373},{"value":-11.88,"timeSeconds":190.208},{"value":-20.34,"timeSeconds":190.3787},{"value":-8.97,"timeSeconds":190.5493},{"value":-13.45,"timeSeconds":190.72},{"value":-8.83,"timeSeconds":190.976},{"value":-14.62,"timeSeconds":191.1467},{"value":-9.33,"timeSeconds":191.3173},{"value":-17.23,"timeSeconds":191.488},{"value":-16.65,"timeSeconds":191.6587},{"value":-21.73,"timeSeconds":191.9147}],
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
