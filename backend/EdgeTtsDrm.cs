using System;
using System.Collections.Generic;
using System.Globalization;
using System.Security.Cryptography;
using System.Text;

namespace Sandhya
{
    /// <summary>
    /// Port of rany2/edge-tts Sec-MS-GEC v2 DRM token generator (CS64 + salted SHA-256).
    /// </summary>
    public static class EdgeTtsDrm
    {
        public const string TrustedClientToken = "6A5AA1D4EAFF4E9FB37E23D68491D6F4";
        public const string ChromiumFullVersion = "143.0.3650.75";
        public const string SecMsGecVersion = "2-" + ChromiumFullVersion;
        private const double WinEpoch = 11644473600.0;
        private const double SecondsToNs = 1e9;

        private static double _clockSkewSeconds = 0.0;
        private static readonly object SkewLock = new object();

        private static readonly uint[] Sha256Initial = new uint[]
        {
            0x6A09E667u, 0xBB67AE85u, 0x3C6EF372u, 0xA54FF53Au,
            0x510E527Fu, 0x9B05688Cu, 0x1F83D9ABu, 0x5BE0CD19u
        };

        private static readonly uint[] Sha256State = new uint[]
        {
            0xFD9FBEA2u, 0x91243CE7u, 0xBE499094u, 0xCD2E1E0Au,
            0x6C006F49u, 0x04BD35ABu, 0xFEB0A7E4u, 0x03EFFBD2u
        };

        private static readonly uint[] Sha256Schedule = new uint[]
        {
            0xEB24BF9Eu, 0x1558691Fu, 0xA0C09EE2u, 0x0CFA32BAu,
            0xA622EE8Cu, 0xD1DD9491u, 0xC0DD25A0u, 0xF9E70AB6u,
            0xF0C31573u, 0x7058CE4Eu, 0x7188E606u, 0x00E5AB33u,
            0xD258B060u, 0x72766564u
        };

        private static readonly uint[] Sha256RoundConstants = new uint[]
        {
            0x428A2F98u, 0x71374491u, 0xB5C0FBCFu, 0xE9B5DBA5u,
            0x3956C25Bu, 0x59F111F1u, 0x923F82A4u, 0xAB1C5ED5u,
            0xD807AA98u, 0x12835B01u, 0x243185BEu, 0x550C7DC3u,
            0x72BE5D74u, 0x80DEB1FEu, 0x9BDC06A7u, 0xC19BF174u,
            0xE49B69C1u, 0xEFBE4786u, 0x0FC19DC6u, 0x240CA1CCu,
            0x2DE92C6Fu, 0x4A7484AAu, 0x5CB0A9DCu, 0x76F988DAu,
            0x983E5152u, 0xA831C66Du, 0xB00327C8u, 0xBF597FC7u,
            0xC6E00BF3u, 0xD5A79147u, 0x06CA6351u, 0x14292967u,
            0x27B70A85u, 0x2E1B2138u, 0x4D2C6DFCu, 0x53380D13u,
            0x650A7354u, 0x766A0ABBu, 0x81C2C92Eu, 0x92722C85u,
            0xA2BFE8A1u, 0xA81A664Bu, 0xC24B8B70u, 0xC76C51A3u,
            0xD192E819u, 0xD6990624u, 0xF40E3585u, 0x106AA070u,
            0x19A4C116u, 0x1E376C08u, 0x2748774Cu, 0x34B0BCB5u,
            0x391C0CB3u, 0x4ED8AA4Au, 0x5B9CCA4Fu, 0x682E6FF3u,
            0x748F82EEu, 0x78A5636Fu, 0x84C87814u, 0x8CC70208u,
            0x90BEFFFAu, 0xA4506CEBu, 0xBEF9A3F7u, 0xC67178F2u
        };

        private const uint Sha256Adjustment = 0xC9DC06A7u;
        private static readonly uint[] Sha256BlockConstants;
        private const uint Sha256Sigma0Adjustment = 0x059C0B80u;
        private const uint Sha256Sigma1Adjustment = 0x000B92C0u;

        private static readonly uint[,] Cs64Coefficients = new uint[,]
        {
            { 0xE82E91B1u, 0xB32700D0u },
            { 0x44DE24C6u, 0x88DFF51Du },
            { 0x3BEB65BCu, 0x29514038u },
            { 0xC89C5933u, 0xB328CBDFu },
            { 0x8D1EC211u, 0xD405B4D5u },
            { 0x314EF5D5u, 0x26E55F3Cu },
            { 0xE92491B1u, 0x607801C6u },
            { 0xF0A5B9D5u, 0x82B2C1FBu },
            { 0x06064CF3u, 0xFA51A3DAu },
            { 0xDA79FA60u, 0x207CC464u },
            { 0xBED20560u, 0x3C3C74F3u },
            { 0x89F9C9F8u, 0xD2D14B61u },
            { 0x35FA38C6u, 0xBB04A2C1u },
            { 0xCB49E3C6u, 0xC5626167u }
        };

        private const uint Cs64Factor = 0x82893933u;
        private const uint Cs64Adjustment0 = 0xF2F90B1Au;
        private const uint Cs64Adjustment1 = 0x0B1A0000u;

        static EdgeTtsDrm()
        {
            Sha256BlockConstants = new uint[64];
            Array.Copy(Sha256RoundConstants, Sha256BlockConstants, 64);
            Sha256BlockConstants[14] = Sha256Adjustment;
        }

        public static void AdjustClockSkew(double skewSeconds)
        {
            lock (SkewLock)
            {
                _clockSkewSeconds += skewSeconds;
            }
        }

        public static double GetUnixTimestamp()
        {
            double skew;
            lock (SkewLock) { skew = _clockSkewSeconds; }
            TimeSpan span = DateTime.UtcNow - new DateTime(1970, 1, 1, 0, 0, 0, DateTimeKind.Utc);
            return span.TotalSeconds + skew;
        }

        public static string GenerateMuid()
        {
            byte[] bytes = new byte[16];
            using (var rng = RandomNumberGenerator.Create())
            {
                rng.GetBytes(bytes);
            }
            var sb = new StringBuilder(32);
            for (int i = 0; i < bytes.Length; i++) sb.Append(bytes[i].ToString("X2"));
            return sb.ToString();
        }

        public static string GenerateSecMsGec()
        {
            return GenerateSecMsGecForTimestamp(GetUnixTimestamp());
        }

        public static string GenerateSecMsGecForTimestamp(double unixTimestamp)
        {
            double ticks = unixTimestamp + WinEpoch;
            ticks -= (ticks % 300.0);
            ticks *= (SecondsToNs / 100.0);
            string strToHash = string.Format(CultureInfo.InvariantCulture, "{0:0}{1}", ticks, TrustedClientToken);
            byte[] data = Encoding.ASCII.GetBytes(strToHash);
            byte[] digest = ComputeSaltedSha256(data);
            uint cs0, cs1;
            ComputeCs64Digest(data, digest, out cs0, out cs1);

            byte[] csBytes = new byte[8];
            Buffer.BlockCopy(BitConverter.GetBytes(cs0), 0, csBytes, 0, 4);
            Buffer.BlockCopy(BitConverter.GetBytes(cs1), 0, csBytes, 4, 4);
            if (!BitConverter.IsLittleEndian)
            {
                Array.Reverse(csBytes, 0, 4);
                Array.Reverse(csBytes, 4, 4);
            }

            return BytesToUpperHex(csBytes) + "-" + BytesToUpperHex(digest);
        }

        private static string BytesToUpperHex(byte[] bytes)
        {
            var sb = new StringBuilder(bytes.Length * 2);
            for (int i = 0; i < bytes.Length; i++) sb.Append(bytes[i].ToString("X2"));
            return sb.ToString();
        }

        private static uint RotR(uint value, int bits)
        {
            return (value >> bits) | (value << (32 - bits));
        }

        private static uint Rol16(uint value)
        {
            return (value << 16) | (value >> 16);
        }

        private static uint Sigma0(uint value)
        {
            return RotR(value, 7) ^ RotR(value, 18) ^ (value >> 3);
        }

        private static uint Sigma1(uint value)
        {
            return RotR(value, 17) ^ RotR(value, 19) ^ (value >> 10);
        }

        private static uint[] Sha256Rounds(uint[] state, List<uint> words, int firstRound)
        {
            uint a = state[0], b = state[1], c = state[2], d = state[3];
            uint e = state[4], f = state[5], g = state[6], h = state[7];
            uint[] constants = (firstRound == 14) ? Sha256BlockConstants : Sha256RoundConstants;

            for (int i = firstRound; i < 64; i++)
            {
                uint s1 = RotR(e, 6) ^ RotR(e, 11) ^ RotR(e, 25);
                uint ch = (e & f) ^ ((~e) & g);
                uint t1 = h + s1 + ch + constants[i] + words[i];
                uint s0 = RotR(a, 2) ^ RotR(a, 13) ^ RotR(a, 22);
                uint maj = (a & b) ^ (a & c) ^ (b & c);
                uint t2 = s0 + maj;

                h = g;
                g = f;
                f = e;
                e = d + t1;
                d = c;
                c = b;
                b = a;
                a = t1 + t2;
            }
            return new uint[] { a, b, c, d, e, f, g, h };
        }

        private static void ExpandSha256Schedule(List<uint> words, int firstWord)
        {
            for (int i = firstWord; i < 64; i++)
            {
                uint x = words[i - 2];
                uint y = words[i - 15];
                uint s1 = Sigma1(x);
                uint s0 = Sigma0(y);
                words.Add(s1 + words[i - 7] + s0 + words[i - 16]);
            }
        }

        private static uint[] Sha256Init(byte[] prefix7)
        {
            var words = new List<uint>(64);
            for (int i = 0; i < 14; i++) words.Add(0u);
            words.Add(((uint)prefix7[0] << 16) | ((uint)prefix7[1] << 8) | prefix7[2]);
            words.Add(((uint)prefix7[3] << 24) | ((uint)prefix7[4] << 16) | ((uint)prefix7[5] << 8) | prefix7[6]);

            for (int i = 16; i < 30; i++)
            {
                uint value = Sha256Schedule[i - 16];
                if (i - 2 >= 14)
                {
                    value += (i == 16) ? (Sigma1(words[i - 2]) ^ Sha256Sigma1Adjustment) : Sigma1(words[i - 2]);
                }
                if (i - 7 >= 14)
                {
                    value += words[i - 7];
                }
                if (i - 15 >= 14)
                {
                    value += (i == 29) ? (Sigma0(words[i - 15]) ^ Sha256Sigma0Adjustment) : Sigma0(words[i - 15]);
                }
                words.Add(value);
            }

            words.Add(
                Sigma1(words[28]) +
                words[23] +
                Sigma0(words[15]) +
                words[14] +
                Sha256Adjustment -
                Sha256RoundConstants[14]
            );
            ExpandSha256Schedule(words, 31);
            uint[] working = Sha256Rounds(Sha256State, words, 14);
            uint[] res = new uint[8];
            for (int i = 0; i < 8; i++) res[i] = Sha256Initial[i] + working[i];
            return res;
        }

        private static byte[] ComputeSaltedSha256(byte[] data)
        {
            if (data.Length < 7) throw new ArgumentException("Token salt must be >= 7 bytes.");
            int length = 57 + data.Length;
            int padZeros = ((55 - length) % 64 + 64) % 64;
            var padded = new List<byte>(data.Length - 7 + 1 + padZeros + 8);
            for (int i = 7; i < data.Length; i++) padded.Add(data[i]);
            padded.Add(0x80);
            for (int i = 0; i < padZeros; i++) padded.Add(0x00);

            ulong bitLen = (ulong)length * 8UL;
            for (int shift = 56; shift >= 0; shift -= 8)
            {
                padded.Add((byte)((bitLen >> shift) & 0xFF));
            }

            byte[] prefix7 = new byte[7];
            Buffer.BlockCopy(data, 0, prefix7, 0, 7);
            uint[] state = Sha256Init(prefix7);

            for (int offset = 0; offset < padded.Count; offset += 64)
            {
                var words = new List<uint>(64);
                for (int j = 0; j < 16; j++)
                {
                    int b = offset + j * 4;
                    words.Add(((uint)padded[b] << 24) | ((uint)padded[b + 1] << 16) | ((uint)padded[b + 2] << 8) | padded[b + 3]);
                }
                ExpandSha256Schedule(words, 16);
                uint[] working = Sha256Rounds(state, words, 0);
                for (int i = 0; i < 8; i++) state[i] += working[i];
            }

            byte[] output = new byte[32];
            for (int i = 0; i < 8; i++)
            {
                output[i * 4] = (byte)((state[i] >> 24) & 0xFF);
                output[i * 4 + 1] = (byte)((state[i] >> 16) & 0xFF);
                output[i * 4 + 2] = (byte)((state[i] >> 8) & 0xFF);
                output[i * 4 + 3] = (byte)(state[i] & 0xFF);
            }
            return output;
        }

        private static List<uint> WordsLe4Even(byte[] input)
        {
            int rem = input.Length % 4;
            int pad = rem == 0 ? 0 : (4 - rem);
            byte[] buf = new byte[input.Length + pad];
            Buffer.BlockCopy(input, 0, buf, 0, input.Length);
            var words = new List<uint>(buf.Length / 4 + 1);
            for (int i = 0; i < buf.Length; i += 4)
            {
                uint w = (uint)buf[i] | ((uint)buf[i + 1] << 8) | ((uint)buf[i + 2] << 16) | ((uint)buf[i + 3] << 24);
                words.Add(w);
            }
            if ((words.Count % 2) != 0) words.Add(0u);
            return words;
        }

        private static void ComputeCs64Digest(byte[] data, byte[] digest, out uint out0, out uint out1)
        {
            uint keyA = ((uint)digest[0] | ((uint)digest[1] << 8) | ((uint)digest[2] << 16) | ((uint)digest[3] << 24)) | 1u;
            uint keyB = ((uint)digest[4] | ((uint)digest[5] << 8) | ((uint)digest[6] << 16) | ((uint)digest[7] << 24)) | 1u;
            uint factor0 = keyA * Cs64Factor;
            uint factor1 = keyB * Cs64Factor;

            var terms = new List<uint>();
            var offsets = new List<uint>();
            for (int i = 0; i < 14; i++)
            {
                terms.Add(Cs64Coefficients[i, 0] * ((i % 2 == 0) ? factor0 : factor1));
                offsets.Add(Cs64Coefficients[i, 1]);
            }

            byte[] prefixed = new byte[data.Length + 1];
            prefixed[0] = 0x00;
            Buffer.BlockCopy(data, 0, prefixed, 1, data.Length);
            List<uint> words = WordsLe4Even(prefixed);

            for (int i = 0; i < words.Count; i++)
            {
                uint word = words[i];
                uint term = word * ((i % 2 == 0) ? keyA : keyB);
                uint offset = Rol16(word) * ((i % 2 == 0) ? 0xEF0569FBu : 0xC31713DBu);
                if (i == 0)
                {
                    term += Cs64Adjustment0 * factor0;
                    offset += Cs64Adjustment1;
                }
                terms.Add(term);
                offsets.Add(offset);
            }

            uint swapAcc = 0, swapLast = 0, state = 0, acc = 0;
            for (int i = 0; i < terms.Count; i += 2)
            {
                uint x = terms[i];
                uint y = terms[i + 1];
                uint t = Rol16(offsets[i] + x);
                uint q = t * 0x76F50F34u;
                swapAcc += Rol16(q) * 0xC3EFEA97u + q;

                t = Rol16(offsets[i + 1] + y);
                q = t * 0x1881CE3Cu;
                swapLast = Rol16(q) * 0x35BD1EC9u + q;
                swapAcc += swapLast;

                state = state * keyA + x;
                state = Rol16(state) * 0xCF98B111u;
                state = Rol16(state) * 0x87085B9Fu;
                state = Rol16(state) * 0x12CEB96Du;
                state = Rol16(state) * 0x257E1D83u;
                acc += state;

                t = state * keyB + y;
                t = Rol16(t) * 0xA27416F5u;
                t = Rol16(t) * 0xD38396FFu;
                state = Rol16(Rol16(t) * 0x7C932B89u) * 0xBFA49F69u;
                acc += state;
            }

            out0 = swapLast ^ state;
            out1 = swapAcc ^ acc;
        }
    }
}
