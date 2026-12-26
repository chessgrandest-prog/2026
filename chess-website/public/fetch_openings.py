"""Download Lichess study PGNs for the opening trainer.

Run once from the folder that holds index.html:   python fetch_openings.py
It creates openings/<studyId>.pgn and openings/index.json. Commit the openings/ folder with your site.
To add a study, add a line to STUDIES: (study id from the URL lichess.org/study/<id>, name shown in the trainer).
Only use studies whose authors allow it, and keep their credit (the trainer shows it from the PGN header).
"""
import json, os, time, urllib.request

STUDIES = [
    ("Of3mcPk8", "Opening Traps"),  
    ("jtlLwUvh", "Caro-Kann Defense"),  
    ("jsSks17H", "Sicilian Defense"),     
    ("vIEKP8t3", "The London System"),      
    ("UzKIIAtz", "French Defense"), 
    ("6qTvB7PB", "English Opening"),       
    ("ZWODtynK", "ALIEN GAMBIT!!"),    
    ("xlbaCwXP", "Ruy Lopez"),    
    ("JkPnQ5g5", "Queen's Gambit"),    
    ("f3nKXjjV", "King's Indian Attack"),    
    ("rlgqOaZK", "King's Indian Defense"),             
    ("A1odpWyJ", "Sicilian Najdorf Repertoire"),
    ("YcFtDNCn", "Sicilian Najdorf Basics"),
    ("A4EBp7Ds", "French Defense Repertoire"),
    ("JgYRYH3Q", "Caro-Kann In Depth"),
    ("iueIVod8", "1. e4 Repertoire for White"),
]

os.makedirs("openings", exist_ok=True)
index = []
for sid, group in STUDIES:
    try:
        req = urllib.request.Request(f"https://lichess.org/api/study/{sid}.pgn?comments=true&variations=true",
                                     headers={"User-Agent": "chess-site-opening-trainer"})
        data = urllib.request.urlopen(req, timeout=30).read()
        open(f"openings/{sid}.pgn", "wb").write(data)
        index.append({"file": f"{sid}.pgn", "group": group})
        print("ok  ", sid, group, len(data), "bytes")
    except Exception as e:
        print("FAIL", sid, e)
    time.sleep(2)  # be polite to the Lichess API
json.dump(index, open("openings/index.json", "w"), indent=1)
print("wrote openings/index.json with", len(index), "studies")
