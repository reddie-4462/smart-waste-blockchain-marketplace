import bcrypt
print(f'bcrypt version: {bcrypt.__version__}')
h = bcrypt.hashpw(b'password', bcrypt.gensalt())
print(f'test hash: {h}')
