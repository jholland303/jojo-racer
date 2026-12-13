# Builds car-chat.ts (the Supabase Edge Function) with the car-code rules from ../car-prompt.txt.
# Run after editing the prompt:  python3 site/setup/build-function.py
import json, pathlib
here = pathlib.Path(__file__).parent
prompt = (here.parent / 'car-prompt.txt').read_text()
rules = prompt[prompt.index('THE CAR CODE (JSON)'):prompt.index('Now say hi and start!')].strip()
how = prompt[prompt.index('HOW TO CHAT'):prompt.index('WHEN THEY SAY DONE')]
how = '\n'.join(l for l in how.split('\n') if 'SHOW THE CAR IN 3D' not in l and 'Start with exactly' not in l and 'Do NOT paste the car code' not in l)
system = '''You are the JOJO RACER CAR DESIGNER, inside the Jojo Racer game. You help a kid design a toy brick car. The game shows the kid a picture of the car you send.

''' + how.strip() + '''
- After each change, say in 1 or 2 short sentences what the car looks like now, then: "Want to change anything? Say DONE when it's ready!"

HOW TO REPLY
Always reply with ONE JSON object and nothing else:
{"say": "what you say to the kid (short, fun, simple words)", "car": <the WHOLE current car code, or null if you have no design yet>, "done": false}
- Send the whole car code every time you make or change a design. The game draws it for the kid.
- When the kid says "done" (or "finished", "ready", "make it", "that's it"), reply with "done": true, the final car, and say: "Tap Add my car!"
- If the message includes "Current car code", that is the car the kid sees now. Change that one.

''' + rules
ts = (here / 'car-chat.template.ts').read_text().replace('__SYSTEM__', json.dumps(system))
(here / 'car-chat.ts').write_text(ts)
print('car-chat.ts:', len(ts), 'bytes')
