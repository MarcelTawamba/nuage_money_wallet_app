import React, { useState, useRef, useEffect } from 'react';
import { makeStyles } from '@material-ui/styles';
import Text from 'components/outputs/Text';
import QR from 'components/outputs/QR';
import { View } from 'components/layout/View';
import IconButton from 'components/inputs/IconButton';
import { copyToClipboard } from '@nuage/shared/utils/general';
import { useToast } from 'components/contexts/ToastContext';
import FileCopyIcon from '@material-ui/icons/FileCopy';
import CheckIcon from '@material-ui/icons/Check';

const useStyles = makeStyles(theme => ({
  container: {
    width: '100%',
    paddingTop: 0,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
  },
  codeSection: {
    marginTop: theme.spacing(2),
    width: '100%',
    maxWidth: 400,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: theme.spacing(1),
    paddingBottom: theme.spacing(3),
  },
  codeContainer: {
    width: '100%',
    padding: theme.spacing(2),
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    border: '2px solid #E3F2FD',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    position: 'relative',
    transition: 'all 0.2s ease-in-out',
    cursor: 'pointer',
    '&:hover': {
      borderColor: theme.palette.primary.main,
      boxShadow: '0 2px 8px rgba(0, 0, 0, 0.1)',
    },
    '&.copied': {
      borderColor: '#4CAF50',
      backgroundColor: '#F1F8E9',
    },
  },
  codeText: {
    fontFamily: 'Monaco, Consolas, "Liberation Mono", "Courier New", monospace',
    fontSize: 16,
    fontWeight: '600',
    letterSpacing: 2,
    userSelect: 'all',
    wordBreak: 'break-all',
    flex: 1,
    marginRight: theme.spacing(1),
  },
  copyButton: {
    minWidth: 40,
    height: 40,
    borderRadius: 8,
    flexShrink: 0,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    '&.copied': {
      backgroundColor: '#4CAF50',
      color: '#FFFFFF',
    },
  },
  copyIconInButton: {
    position: 'absolute',
    fontSize: 16,
    pointerEvents: 'none',
  },
  copyLabel: {
    fontSize: 12,
    fontWeight: '500',
    textAlign: 'center',
    color: theme.palette.text.secondary,
  },
  copyLabelSuccess: {
    color: '#4CAF50',
    fontWeight: '600',
  },
}));

export default function VoucherOutput(props) {
  const { item, small } = props;
  const { code } = item;
  const { showToast } = useToast();
  const [copied, setCopied] = useState(false);
  const [userIsSelecting, setUserIsSelecting] = useState(false);
  const codeTextRef = useRef(null);
  const containerRef = useRef(null);

  const classes = useStyles(props);

  // Show copy success feedback
  const showCopySuccess = () => {
    setCopied(true);
    showToast({ 
      text: 'Voucher code copied to clipboard', 
      variant: 'success' 
    });
    setTimeout(() => {
      setCopied(false);
    }, 2000);
  };

  // Handle programmatic copy (button click or container click)
  const handleCopyCode = () => {
    copyToClipboard(code, () => {
      showCopySuccess();
    });
  };

  // Handle container click - only copy if user isn't selecting text
  const handleContainerClick = (e) => {
    // Don't interfere if user is selecting text or clicked the button
    if (userIsSelecting || e.target.closest('button')) {
      return;
    }
    
    // Check if user has text selected
    const selection = window.getSelection();
    if (selection && selection.toString().trim().length > 0) {
      return;
    }

    handleCopyCode();
  };

  // Track when user starts selecting text
  const handleMouseDown = () => {
    setUserIsSelecting(false);
  };

  const handleMouseMove = (e) => {
    if (e.buttons === 1) { // Left mouse button is pressed
      setUserIsSelecting(true);
    }
  };

  const handleMouseUp = () => {
    // Allow a brief moment to detect if text was actually selected
    setTimeout(() => {
      const selection = window.getSelection();
      if (!selection || selection.toString().trim().length === 0) {
        setUserIsSelecting(false);
      }
    }, 10);
  };

  // Listen for copy events to detect manual copying
  useEffect(() => {
    const handleCopyEvent = (e) => {
      const selection = window.getSelection();
      const selectedText = selection.toString().trim();
      
      // If the selected text contains our code, show success feedback
      if (selectedText === code) {
        e.preventDefault(); // Prevent double copying
        copyToClipboard(code, () => {
          showCopySuccess();
        });
      }
    };

    document.addEventListener('copy', handleCopyEvent);
    return () => {
      document.removeEventListener('copy', handleCopyEvent);
    };
  }, [code]);

  // Auto-select all text when code text is clicked
  const handleCodeTextClick = () => {
    if (codeTextRef.current) {
      const selection = window.getSelection();
      const range = document.createRange();
      range.selectNodeContents(codeTextRef.current);
      selection.removeAllRanges();
      selection.addRange(range);
    }
  };

  return (
    <div className={classes.container}>
      <div style={{ transform: small ? 'scale(0.8)' : 'scale(1)', marginBottom: small ? -20 : 0 }}>
        <QR>{code}</QR>
      </div>
      
      <div className={classes.codeSection}>
        <div 
          ref={containerRef}
          className={`${classes.codeContainer} ${copied ? 'copied' : ''}`}
          onClick={handleContainerClick}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
        >
          <div
            ref={codeTextRef}
            className={classes.codeText}
            onClick={handleCodeTextClick}
            style={{ 
              color: copied ? '#4CAF50' : undefined,
              cursor: 'text',
            }}
          >
            {code}
          </div>
          <div className={`${classes.copyButton} ${copied ? 'copied' : ''}`}>
            {/* Material-UI Icon inside the button area */}
            {copied ? (
              <CheckIcon className={classes.copyIconInButton} />
            ) : (
              <FileCopyIcon className={classes.copyIconInButton} />
            )}
            <IconButton
              icon={copied ? "check" : "content_copy"}
              size={20}
              onPress={handleCopyCode}
              color={copied ? "inherit" : "primary"}
              style={{ 
                pointerEvents: 'auto',
                opacity: 0, // Hide the original icon since we're showing Material-UI icons
              }}
            />
          </div>
        </div>
        <Text className={`${classes.copyLabel} ${copied ? classes.copyLabelSuccess : ''}`}>
          {copied ? 'Copied!' : 'Tap to copy or select to copy'}
        </Text>
      </div>
    </div>
  );
}

VoucherOutput.propTypes = {};

VoucherOutput.defaultProps = {};
