"use client"

import { useRef, useEffect } from "react";

export function MonkeyImage(){
    const canvasRef = useRef(null)

    useEffect(() => {
        if(!canvasRef.current || !window.cv) return;

    }, [canvasRef]) 
    return (
        <>
            <canvas ref={canvasRef}id='OutputCanvas' />
        </>
    )
}