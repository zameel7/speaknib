//! Names of people: from the Mac's contacts, or from a contacts file. Nothing but the names is read.

use speaknib_words::memory::Memory;

use crate::own;

/// Adds to those there are. How many there are now.
pub fn add(memory: &Memory, new: Vec<String>) -> Result<usize, String> {
    let mut all = own::contacts(memory);
    all.extend(new);
    all.sort();
    all.dedup();
    memory.write("names", &serde_json::to_string(&all).map_err(|e| e.to_string())?)?;
    Ok(all.len())
}

/// The names in a .vcf file: the FN of each contact.
pub fn names(file: &[u8]) -> Vec<String> {
    let mut lines: Vec<Vec<u8>> = Vec::new();
    for l in decode(file).split(|b| *b == b'\n') {
        let l = l.strip_suffix(b"\r").unwrap_or(l);
        match lines.last_mut() {
            // a long line goes on, after a space
            Some(last) if l.starts_with(b" ") || l.starts_with(b"\t") => last.extend(&l[1..]),
            // quoted-printable has its own way, a "=" at the end
            Some(last) if quoted(last) && last.ends_with(b"=") => {
                last.pop();
                last.extend(l);
            }
            _ => lines.push(l.to_vec()),
        }
    }
    let mut all: Vec<String> = lines.iter().filter_map(|l| name(l)).collect();
    all.sort();
    all.dedup();
    all
}

/// UTF-16, with its mark, into UTF-8.
fn decode(file: &[u8]) -> Vec<u8> {
    let wide = |of: fn([u8; 2]) -> u16| String::from_utf16_lossy(&file[2..].chunks_exact(2).map(|b| of([b[0], b[1]])).collect::<Vec<_>>()).into_bytes();
    match file {
        [0xff, 0xfe, ..] => wide(u16::from_le_bytes),
        [0xfe, 0xff, ..] => wide(u16::from_be_bytes),
        [0xef, 0xbb, 0xbf, rest @ ..] => rest.to_vec(),
        _ => file.to_vec(),
    }
}

/// A line's property with its parameters, in capitals, and its value.
fn split(line: &[u8]) -> Option<(String, &[u8])> {
    let mut quotes = false;
    let at = line.iter().position(|b| {
        quotes ^= *b == b'"';
        *b == b':' && !quotes
    })?;
    Some((String::from_utf8_lossy(&line[..at]).to_uppercase(), &line[at + 1..]))
}

fn quoted(line: &[u8]) -> bool {
    split(line).is_some_and(|(p, _)| p.contains("QUOTED-PRINTABLE"))
}

fn name(line: &[u8]) -> Option<String> {
    let (property, value) = split(line)?;
    // "item1.FN;CHARSET=UTF-8"
    let which = property.split(';').next()?;
    if which.rsplit('.').next() != Some("FN") {
        return None;
    }
    let value = if quoted(line) { unquote(value) } else { value.to_vec() };
    let value = match String::from_utf8(value) {
        Ok(v) => v,
        // an old file: Latin-1
        Err(e) => e.into_bytes().iter().map(|b| *b as char).collect(),
    };
    let mut plain = String::new();
    let mut chars = value.chars();
    while let Some(c) = chars.next() {
        match c {
            '\\' => match chars.next() {
                Some('n' | 'N') | None => plain.push(' '),
                Some(c) => plain.push(c),
            },
            c => plain.push(c),
        }
    }
    let plain = plain.split_whitespace().collect::<Vec<_>>().join(" ");
    plain.chars().any(char::is_alphabetic).then_some(plain)
}

fn unquote(value: &[u8]) -> Vec<u8> {
    let mut out = Vec::new();
    let mut i = 0;
    while i < value.len() {
        let code = value.get(i + 1..i + 3).and_then(|h| std::str::from_utf8(h).ok()).and_then(|h| u8::from_str_radix(h, 16).ok());
        match (value[i], code) {
            (b'=', Some(b)) => {
                out.push(b);
                i += 3;
            }
            (b, _) => {
                out.push(b);
                i += 1;
            }
        }
    }
    out
}

/// Asks the first time, and waits for the answer: not for the main thread.
#[cfg(target_os = "macos")]
pub fn read() -> Result<Vec<String>, String> {
    use std::cell::RefCell;
    use std::ptr::NonNull;
    use std::sync::mpsc::channel;

    use block2::RcBlock;
    use objc2::AnyThread;
    use objc2::runtime::{Bool, ProtocolObject};
    use objc2_contacts::{CNContact, CNContactFamilyNameKey, CNContactFetchRequest, CNContactGivenNameKey, CNContactMiddleNameKey, CNContactNicknameKey, CNContactStore, CNEntityType, CNKeyDescriptor};
    use objc2_foundation::{NSArray, NSError};

    // SAFETY: a plain new object, used on this thread
    let store = unsafe { CNContactStore::new() };
    let (tx, rx) = channel();
    let answer = RcBlock::new(move |yes: Bool, _: *mut NSError| {
        let _ = tx.send(yes.as_bool());
    });
    // SAFETY: the block may be called on any thread, and only sends
    unsafe { store.requestAccessForEntityType_completionHandler(CNEntityType::Contacts, &answer) };
    if !rx.recv().unwrap_or(false) {
        return Err("Speaknib may not read your contacts. You can allow it in System Settings, under Privacy & Security > Contacts.".into());
    }

    let all = RefCell::new(Vec::new());
    let mut error = None;
    // SAFETY: only the properties asked for are read, while each contact is lent to the block
    let done = unsafe {
        let keys = [CNContactGivenNameKey, CNContactMiddleNameKey, CNContactFamilyNameKey, CNContactNicknameKey];
        let keys = keys.map(|k| ProtocolObject::<dyn CNKeyDescriptor>::from_ref(k));
        let want = CNContactFetchRequest::initWithKeysToFetch(CNContactFetchRequest::alloc(), &NSArray::from_slice(&keys));
        let take = |c: NonNull<CNContact>, _: NonNull<Bool>| {
            let c = c.as_ref();
            let full = [c.givenName(), c.middleName(), c.familyName()].map(|n| n.to_string()).join(" ");
            for n in [full, c.nickname().to_string()] {
                let n = n.split_whitespace().collect::<Vec<_>>().join(" ");
                if !n.is_empty() {
                    all.borrow_mut().push(n);
                }
            }
        };
        store.enumerateContactsWithFetchRequest_error_usingBlock(&want, Some(&mut error), &RcBlock::new(take))
    };
    match (done, error) {
        (false, Some(e)) => Err(format!("Couldn't read your contacts: {}", e.localizedDescription())),
        (false, None) => Err("Couldn't read your contacts.".into()),
        _ if all.borrow().is_empty() => Err("There are no names in your contacts.".into()),
        _ => Ok(all.take()),
    }
}

#[cfg(not(target_os = "macos"))]
pub fn read() -> Result<Vec<String>, String> {
    Err("Speaknib can read contacts only on a Mac. Choose a contacts file instead.".into())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_names_of_a_file() {
        let file = "BEGIN:VCARD\r\nVERSION:3.0\r\nN:Nair;Priya;;;\r\nFN:Priya Nair\r\nTEL:123\r\nEND:VCARD\r\n\
            BEGIN:VCARD\nitem1.FN;CHARSET=UTF-8:José\\, the\n  baker\nNOTE:FN:not a name\nEND:VCARD\n\
            fn;X=\"a:b\":O'Brien\\; Pat\nFN:Priya Nair\nFN:\nFN:+91 12345\nFNX:No\n";
        assert_eq!(names(file.as_bytes()), ["José, the baker", "O'Brien; Pat", "Priya Nair"]);
    }

    #[test]
    fn reads_old_files() {
        let file = b"FN;CHARSET=UTF-8;ENCODING=QUOTED-PRINTABLE:Zo=C3=AB=20=\r\nM=C3=BCller\r\nFN:Ren\xe9\r\n";
        assert_eq!(names(file), ["René", "Zoë Müller"]);
        assert_eq!(names(b"FN;QUOTED-PRINTABLE:50= a=Z1"), ["50= a=Z1"]);
        let wide: Vec<u8> = "\u{feff}FN:李雷\r\n".encode_utf16().flat_map(u16::to_le_bytes).collect();
        assert_eq!(names(&wide), ["李雷"]);
        assert!(names(b"").is_empty());
        assert!(names(&[0xff, 0xfe, 0x41]).is_empty());
        assert!(names(&[0, 159, 146, 150, b':', b'\n']).is_empty());
    }

    #[test]
    fn adds_to_what_is_there() {
        let dir = std::env::temp_dir().join(format!("speaknib-contacts-{}", std::process::id()));
        let m = Memory::new(&dir);
        assert_eq!(add(&m, vec!["B".into(), "A".into()]), Ok(2));
        assert_eq!(add(&m, vec!["B".into(), "C".into()]), Ok(3));
        assert_eq!(own::contacts(&m), ["A", "B", "C"]);
        std::fs::remove_dir_all(dir).unwrap();
    }
}
