# Registers every aircraft file found in src/aircraft/types.
import re,os
r=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); p=r+'/src/aircraft/index.js'; s=open(p).read()
ids="f5e f15a f14d f22a a10a f16c f35a mig23ml mig29 su27 su57 su25 mig31 su35 miragef1 mirage2000 gripen typhoon seaharrier tornado rafale".split()
have=[i for i in ids if os.path.exists(f'{r}/src/aircraft/types/{i}.js')]
s=re.sub(r"(import \w+ from './types/\w+\.js';\n)+", "".join(f"import {i} from './types/{i}.js';\n" for i in have), s)
s=re.sub(r"export const TYPES = \{[^}]*\};", "export const TYPES = { "+", ".join(have)+" };", s)
open(p,'w').write(s); print(len(have),'types')
