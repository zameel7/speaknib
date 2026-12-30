// The Rust engine (mobile/engine/src/ios.rs). A dictation is freed once, and used from one thread at a time.
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

// what the app remembers is kept in dir
void *speaknib_open(const char *dir);
bool speaknib_warm(const void *engine, const char *path);
// "words", "names", "settings", "said" and "stats", as JSON
char *speaknib_read(const void *engine, const char *name);
bool speaknib_write(const void *engine, const char *name, const char *json);
bool speaknib_forget(const void *engine, uint64_t at);
// said: {"text","seconds","at","day"}
bool speaknib_note(const void *engine, const char *said);

// among: [{"path","lang"}], the one spoken last first
void *speaknib_start(const void *engine, const char *among);
char *speaknib_push(void *dictation, const float *pcm, size_t n);
// end: {"at","day"}; gives {"text","lang"}
char *speaknib_finish(void *dictation, const char *end);
void speaknib_free(void *dictation);
void speaknib_free_text(char *text);
