# USAGE

## NAME

yaal - Yet Another Awesome List

## SYNOPSIS

**vp run dev**

**vp run build**

## DESCRIPTION

**vp run dev** starts the development server.

**vp run build** builds the application for production.

The tool automatically detects configuration and README files by checking:

1. Parent directory first (`../yaal.config.yaml`, `../README.md`)
2. Local directory as fallback (`./yaal.config.yaml`, `./README.md`)

## EXAMPLES

Start development server with automatic file detection:

```bash
vp run dev
```

Build with automatic file detection:

```bash
vp run build
```
