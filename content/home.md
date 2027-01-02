---
# The log on the home page. Each "## Heading" is a part, and a line of three dashes starts a
# new segment in the same part. Delete everything below the second line of dashes and the
# page lists your projects and tools by itself.
---

## Built

I built ==[an 8-bit ALU out of 961 NAND gates](/projects/alu/)== in Digital Logic Sim. It
adds, subtracts and does logic on two 8-bit numbers, and the write-up follows its slowest
path from input to output.

![ADDSUB-8: inputs A, K and B on the left; B and K go into an XOR-8, then eight full adders in a chain lead to S and Cout](./projects/alu/addsub-8.png "Eight full adders in a chain: [how the ALU adds and subtracts](/projects/alu/#adding-and-subtracting)."){wide}

---

I built [a 16-bit adder in Minecraft](/projects/minecraft-adder/) from 16 full adders in
sequence, each passing its carry to the next.

## Building {.building}

I'm working on [a clocked redstone adder and ALU](/projects/roadmap/#clocked-redstone-adder-and-alu-in-progress).
It needs latches, flip-flops and registers, clock design and repeater timing, and counters
and an instruction ROM.

## Lined up {.planned}

In digital design I have
[an adder/subtractor and ALU in SystemVerilog](/projects/roadmap/#16-bit-addersubtractor-and-8-bit-alu-in-systemverilog),
[a UART](/projects/roadmap/#uart-transmitter-and-receiver) and
[a RISC-V CPU](/projects/roadmap/#rv32i-risc-v-cpu) planned. There are also FPGA boards,
audio effects, power electronics and embedded work:
[every project, built and planned](/projects/).

## Tools

I also make tools to fill gaps that existing ones did not.

For Ontario Tech students:
[turn your schedule into a calendar file](https://areeb-ece.github.io/otucalendar/) with OTU Calendar,
[work out what you need on the final](https://areeb-ece.github.io/GPATools/) with GPA Tools, and
[see which courses are open to you next](https://areeb-ece.github.io/prereqflow/) with PrereqFlow.

For anyone: [plan a Satisfactory factory](https://areeb-ece.github.io/satisfactorytools/),
[put prayer times on your calendar](https://areeb-ece.github.io/PrayerCalendar/),
[take a differential equation through the Laplace transform](https://areeb-ece.github.io/LaplaceAnalyser/),
[follow a Rubik's cube algorithm turn by turn](https://areeb-ece.github.io/CubeTrace/), or
[train your ear and learn music theory](https://areeb-ece.github.io/HomeNote/).

There's also code for [setting up an iCAN CX68 keyboard on Linux](/tools/cx68/) and
[exporting Digital Logic Sim circuits as images](/tools/dls-image-exporter/).
[All the tools, with notes and code](/tools/).
