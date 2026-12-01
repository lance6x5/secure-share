// A short list of the most common leaked passwords and password stems, most
// common first, compiled for Sealed from widely published "top passwords"
// rankings (facts, not a copyrighted work). Used only by the local strength
// checker; matching ignores case and simple l33t substitutions.
export const COMMON_PASSWORDS = Object.freeze(
  `123456 password 123456789 12345678 12345 qwerty 1234567 111111 1234567890 123123
abc123 1234 password1 iloveyou 1q2w3e4r 000000 qwerty123 zaq12wsx dragon sunshine
princess letmein 654321 monkey 27653 1qaz2wsx 123321 qwertyuiop superman asdfghjkl
football baseball welcome admin login master hello freedom whatever qazwsx
trustno1 starwars shadow michael jennifer jordan hunter killer passw0rd charlie
mustang 696969 batman access 666666 121212 7777777 888888 donald flower
loveme ashley bailey 159753 nicole daniel jessica pepper soccer hockey
computer michelle tigger summer secret winter spring autumn love buster
ginger thomas robert matrix cheese pokemon naruto chocolate liverpool chelsea
arsenal samsung google apple orange banana purple yellow silver golden
internet blink182 cookie hannah maggie taylor andrew joshua harley ranger
biteme fuckyou fuckme asshole 11111111 112233 987654321 aaaaaa abcdef abcd1234
qwe123 asd123 zxcvbnm asdf qwer 1111 0000 2000 test test123 guest
changeme default root toor pass pass123 password123 admin123 welcome1 letmein1
monkey123 dragon123 iloveyou1 princess1 sunshine1 football1 superman1 batman1
q1w2e3r4 1q2w3e 1qaz 2wsx 3edc zxcvbn qwertz azerty 147258369 147258
5201314 woaini 789456123 123qwe 1234qwer qwerty1 lovely flowers angel
babygirl family friends forever peanut jesus christ blessed heaven
hello123 mypassword p@ssw0rd p@ssword passwort motdepasse contrasena senha
wifi wireless router network netgear linksys dlink tplink`
    .split(/\s+/)
    .filter(Boolean)
);
