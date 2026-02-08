#pragma once

#include <mach/mach_time.h>
#include <unistd.h>
#include <stdint.h>

namespace texture_producer {

inline uint64_t getTimeMicros() {
    static mach_timebase_info_data_t timebase = {0, 0};
    if (timebase.denom == 0) {
        mach_timebase_info(&timebase);
    }
    uint64_t now = mach_absolute_time();
    return (now * timebase.numer / timebase.denom) / 1000;
}

inline void sleepMicros(uint64_t micros) {
    usleep(static_cast<useconds_t>(micros));
}

}  // namespace texture_producer
